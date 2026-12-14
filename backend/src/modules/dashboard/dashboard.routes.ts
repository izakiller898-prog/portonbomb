import { FastifyInstance } from 'fastify';
import { authenticateUser } from '../../middlewares/auth.js';
import { getAdminClient } from '../../lib/supabase.js';
import { isSupabaseConfigured } from '../../config/env.js';

export async function dashboardRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/summary',
    {
      preHandler: [authenticateUser],
      schema: {
        description: 'Resumen operacional del dashboard de monitoreo en tiempo real',
        tags: ['Dashboard'],
      },
    },
    async (request, reply) => {
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        // Mock data fallback if Supabase credentials are not configured yet
        return reply.send({
          total_gates: 6,
          gates_by_status: {
            normal: 2,
            warning: 1,
            critical: 1,
            offline: 1,
            no_data: 1,
          },
          alerts_summary: {
            open: 1,
            acknowledged: 1,
            resolved: 1,
            critical_open: 1,
          },
          sites_summary: [
            { id: '22222222-2222-2222-2222-222222222221', name: '[DEMO] Sede Central Santiago', total_gates: 2, critical_gates: 0 },
            { id: '22222222-2222-2222-2222-222222222222', name: '[DEMO] Planta Logística Pudahuel', total_gates: 2, critical_gates: 1 },
            { id: '22222222-2222-2222-2222-222222222223', name: '[DEMO] Centro de Distribución Quilicura', total_gates: 2, critical_gates: 0 },
          ],
          recent_critical_alerts: [
            {
              id: '55555555-5555-5555-5555-555555555551',
              gate_name: '[DEMO] Portón Andén Norte',
              alert_type: 'OVERCURRENT',
              severity: 'CRITICAL',
              message: '[DEMO] Consumo eléctrico de 9.4A supera el límite de 8.5A en ciclo de apertura',
              created_at: new Date(Date.now() - 25 * 60000).toISOString(),
              status: 'OPEN',
            },
          ],
          recent_events: [
            {
              id: 'evt-001',
              gate_name: '[DEMO] Portón Acceso Principal',
              voltage: 221.4,
              current: 0.35,
              temperature: 38.2,
              received_at: new Date(Date.now() - 2 * 60000).toISOString(),
            },
          ],
          timestamp: new Date().toISOString(),
        });
      }

      const client = request.supabaseUserClient || getAdminClient();

      // If technician, filter by assigned gates
      let assignedGateIds: string[] = [];
      if (user.role === 'technician') {
        const { data: assignments } = await client
          .from('gate_assignments')
          .select('gate_id')
          .eq('profile_id', user.id)
          .is('unassigned_at', null);

        assignedGateIds = (assignments || []).map((a) => a.gate_id);
      }

      // Query Gates
      let gatesQuery = client
        .from('gates')
        .select('id, operational_status, site_id, name, is_active')
        .eq('company_id', user.company_id)
        .eq('is_active', true);

      if (user.role === 'technician') {
        gatesQuery = gatesQuery.in('id', assignedGateIds.length > 0 ? assignedGateIds : ['00000000-0000-0000-0000-000000000000']);
      }

      const { data: gates, error: gatesError } = await gatesQuery;
      if (gatesError) throw gatesError;

      const totalGates = gates?.length || 0;
      const gatesByStatus = {
        normal: 0,
        warning: 0,
        critical: 0,
        offline: 0,
        no_data: 0,
      };

      gates?.forEach((g) => {
        const s = g.operational_status as keyof typeof gatesByStatus;
        if (gatesByStatus[s] !== undefined) {
          gatesByStatus[s]++;
        } else {
          gatesByStatus.no_data++;
        }
      });

      // Query Alerts Summary
      let alertsQuery = client
        .from('alerts')
        .select('id, status, severity, gate_id')
        .eq('company_id', user.company_id);

      if (user.role === 'technician') {
        alertsQuery = alertsQuery.in('gate_id', assignedGateIds.length > 0 ? assignedGateIds : ['00000000-0000-0000-0000-000000000000']);
      }

      const { data: alerts } = await alertsQuery;

      const alertsSummary = {
        open: 0,
        acknowledged: 0,
        resolved: 0,
        critical_open: 0,
      };

      alerts?.forEach((a) => {
        if (a.status === 'OPEN') {
          alertsSummary.open++;
          if (a.severity === 'CRITICAL') alertsSummary.critical_open++;
        } else if (a.status === 'ACKNOWLEDGED') {
          alertsSummary.acknowledged++;
        } else if (a.status === 'RESOLVED') {
          alertsSummary.resolved++;
        }
      });

      // Query Recent Critical Alerts (up to 5)
      let recentCritQuery = client
        .from('alerts')
        .select(`
          id,
          alert_type,
          severity,
          message,
          created_at,
          status,
          gate:gates (id, name, code)
        `)
        .eq('company_id', user.company_id)
        .eq('severity', 'CRITICAL')
        .eq('status', 'OPEN')
        .order('created_at', { ascending: false })
        .limit(5);

      if (user.role === 'technician') {
        recentCritQuery = recentCritQuery.in('gate_id', assignedGateIds.length > 0 ? assignedGateIds : ['00000000-0000-0000-0000-000000000000']);
      }

      const { data: recentCrit } = await recentCritQuery;

      // Query Recent Events
      let recentEventsQuery = client
        .from('telemetry')
        .select(`
          id,
          voltage,
          current,
          temperature,
          received_at,
          gate:gates (id, name, code)
        `)
        .eq('company_id', user.company_id)
        .order('received_at', { ascending: false })
        .limit(10);

      if (user.role === 'technician') {
        recentEventsQuery = recentEventsQuery.in('gate_id', assignedGateIds.length > 0 ? assignedGateIds : ['00000000-0000-0000-0000-000000000000']);
      }

      const { data: recentEvents } = await recentEventsQuery;

      // Query Sites Summary
      const { data: sites } = await client
        .from('sites')
        .select('id, name')
        .eq('company_id', user.company_id)
        .eq('is_active', true);

      const sitesSummary = (sites || []).map((s) => {
        const siteGates = (gates || []).filter((g) => g.site_id === s.id);
        const criticalGates = siteGates.filter((g) => g.operational_status === 'critical').length;
        return {
          id: s.id,
          name: s.name,
          total_gates: siteGates.length,
          critical_gates: criticalGates,
        };
      });

      return reply.send({
        total_gates: totalGates,
        gates_by_status: gatesByStatus,
        alerts_summary: alertsSummary,
        sites_summary: sitesSummary,
        recent_critical_alerts: recentCrit || [],
        recent_events: recentEvents || [],
        timestamp: new Date().toISOString(),
      });
    }
  );
}

