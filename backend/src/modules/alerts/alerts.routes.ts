import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticateUser } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/roles.js';
import { getAdminClient } from '../../lib/supabase.js';
import { BadRequestError, NotFoundError, ForbiddenError } from '../../lib/errors.js';
import { isSupabaseConfigured } from '../../config/env.js';

const QuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']).optional(),
  severity: z.enum(['INFO', 'WARNING', 'CRITICAL']).optional(),
  gate_id: z.string().uuid().optional(),
  search: z.string().optional(),
  start_date: z.string().datetime().optional(),
  end_date: z.string().datetime().optional(),
});

const AcknowledgeSchema = z.object({
  comment: z.string().max(500).optional(),
});

const ResolveSchema = z.object({
  resolution_notes: z.string().min(5, {
    message: 'La nota de resolución es obligatoria (mínimo 5 caracteres)',
  }).max(2000),
});

export async function alertsRoutes(fastify: FastifyInstance) {
  /**
   * GET /api/v1/alerts
   * Paginated and filtered list of alerts
   */
  fastify.get(
    '/',
    {
      preHandler: [authenticateUser],
      schema: {
        description: 'Listado paginado y filtrable de alertas operacionales',
        tags: ['Alertas'],
      },
    },
    async (request, reply) => {
      const user = request.user!;
      const query = QuerySchema.parse(request.query);

      if (!isSupabaseConfigured()) {
        return reply.send({
          data: [
            {
              id: '55555555-5555-5555-5555-555555555551',
              alert_type: 'OVERCURRENT',
              severity: 'CRITICAL',
              message: '[DEMO] Consumo eléctrico de 9.4A supera el límite de 8.5A en ciclo de apertura',
              status: 'OPEN',
              created_at: new Date(Date.now() - 25 * 60000).toISOString(),
              gate: { id: '33333333-3333-3333-3333-333333333333', name: '[DEMO] Portón Andén Norte', code: 'PORT-003' },
            },
            {
              id: '55555555-5555-5555-5555-555555555552',
              alert_type: 'OVERHEAT',
              severity: 'WARNING',
              message: '[DEMO] Temperatura del bobinado de 67.8°C supera umbral de 65°C',
              status: 'ACKNOWLEDGED',
              created_at: new Date(Date.now() - 2 * 3600000).toISOString(),
              gate: { id: '33333333-3333-3333-3333-333333333332', name: '[DEMO] Portón Carga y Descarga', code: 'PORT-002' },
            },
            {
              id: '55555555-5555-5555-5555-555555555553',
              alert_type: 'UNDERVOLTAGE',
              severity: 'WARNING',
              message: '[DEMO] Caída momentánea de tensión de alimentación a 191V',
              status: 'RESOLVED',
              created_at: new Date(Date.now() - 24 * 3600000).toISOString(),
              resolution_notes: 'Se verificó conexión del tablero general de distribución.',
              gate: { id: '33333333-3333-3333-3333-333333333331', name: '[DEMO] Portón Acceso Principal', code: 'PORT-001' },
            },
          ],
          pagination: {
            page: query.page,
            limit: query.limit,
            total: 3,
            total_pages: 1,
          },
        });
      }

      const client = request.supabaseUserClient || getAdminClient();

      let dbQuery = client
        .from('alerts')
        .select(`
          id,
          company_id,
          gate_id,
          device_id,
          alert_type,
          severity,
          message,
          status,
          deduplication_key,
          assigned_to,
          acknowledged_by,
          acknowledged_at,
          resolved_by,
          resolved_at,
          resolution_notes,
          read_at,
          created_at,
          updated_at,
          gate:gates (id, name, code, site:sites (id, name)),
          device:devices (id, device_uid, name)
        `, { count: 'exact' })
        .eq('company_id', user.company_id);

      if (query.status) dbQuery = dbQuery.eq('status', query.status);
      if (query.severity) dbQuery = dbQuery.eq('severity', query.severity);
      if (query.gate_id) dbQuery = dbQuery.eq('gate_id', query.gate_id);
      if (query.start_date) dbQuery = dbQuery.gte('created_at', query.start_date);
      if (query.end_date) dbQuery = dbQuery.lte('created_at', query.end_date);
      if (query.search) {
        dbQuery = dbQuery.or(`message.ilike.%${query.search}%,alert_type.ilike.%${query.search}%`);
      }

      const from = (query.page - 1) * query.limit;
      const to = from + query.limit - 1;

      dbQuery = dbQuery.order('created_at', { ascending: false }).range(from, to);

      const { data, count, error } = await dbQuery;
      if (error) throw error;

      return reply.send({
        data: data || [],
        pagination: {
          page: query.page,
          limit: query.limit,
          total: count || 0,
          total_pages: Math.ceil((count || 0) / query.limit),
        },
      });
    }
  );

  /**
   * GET /api/v1/alerts/:id
   * Detail view of alert including event timeline and technical payload
   */
  fastify.get(
    '/:id',
    {
      preHandler: [authenticateUser],
      schema: {
        description: 'Obtener detalle completo de una alerta con bitácora técnica',
        tags: ['Alertas'],
      },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({
          id,
          alert_type: 'OVERCURRENT',
          severity: 'CRITICAL',
          message: '[DEMO] Consumo eléctrico de 9.4A supera el límite de 8.5A en ciclo de apertura',
          status: 'OPEN',
          created_at: new Date(Date.now() - 25 * 60000).toISOString(),
          raw_payload: { current: 9.42, voltage: 218.4, temperature: 61.2 },
          gate: { id: '33333333-3333-3333-3333-333333333333', name: '[DEMO] Portón Andén Norte', code: 'PORT-003' },
          events: [
            {
              id: 'evt-1',
              from_status: null,
              to_status: 'OPEN',
              comment: 'Disparo de alerta automático',
              created_at: new Date(Date.now() - 25 * 60000).toISOString(),
            },
          ],
        });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data: alert, error: alertError } = await client
        .from('alerts')
        .select(`
          *,
          gate:gates (*, site:sites (*)),
          device:devices (*),
          acknowledged_profile:profiles!alerts_acknowledged_by_fkey (id, first_name, last_name, email),
          resolved_profile:profiles!alerts_resolved_by_fkey (id, first_name, last_name, email)
        `)
        .eq('id', id)
        .eq('company_id', user.company_id)
        .maybeSingle();

      if (alertError || !alert) {
        throw new NotFoundError('Alerta no encontrada o no autorizada');
      }

      // Fetch timeline events
      const { data: events } = await client
        .from('alert_events')
        .select(`
          id,
          from_status,
          to_status,
          comment,
          created_at,
          actor:profiles (id, first_name, last_name, email)
        `)
        .eq('alert_id', id)
        .order('created_at', { ascending: true });

      return reply.send({
        ...alert,
        events: events || [],
      });
    }
  );

  /**
   * POST /api/v1/alerts/:id/acknowledge
   * Mark alert as ACKNOWLEDGED (En atención)
   */
  fastify.post(
    '/:id/acknowledge',
    {
      preHandler: [authenticateUser, requireRole(['admin', 'technician'])],
      schema: {
        description: 'Tomar alerta y marcar en atención operativa',
        tags: ['Alertas'],
      },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = AcknowledgeSchema.parse(request.body || {});
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({
          success: true,
          alert_id: id,
          status: 'ACKNOWLEDGED',
          acknowledged_at: new Date().toISOString(),
          message: 'Alerta tomada en atención con éxito (modo demo)',
        });
      }

      const client = request.supabaseUserClient || getAdminClient();

      // Call database RPC for atomic transition & audit
      const { data, error } = await client.rpc('acknowledge_alert_rpc', {
        p_alert_id: id,
        p_comment: body.comment || null,
      });

      if (error) {
        throw new BadRequestError(`Fallo al tomar alerta: ${error.message}`);
      }

      return reply.send({
        success: true,
        alert: data,
        message: 'Alerta tomada en atención correctamente',
      });
    }
  );

  /**
   * POST /api/v1/alerts/:id/resolve
   * Resolve alert with mandatory resolution note
   */
  fastify.post(
    '/:id/resolve',
    {
      preHandler: [authenticateUser, requireRole(['admin', 'technician'])],
      schema: {
        description: 'Resolver alerta requiriendo nota obligatoria de resolución',
        tags: ['Alertas'],
      },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = ResolveSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({
          success: true,
          alert_id: id,
          status: 'RESOLVED',
          resolved_at: new Date().toISOString(),
          resolution_notes: body.resolution_notes,
          message: 'Alerta resuelta con éxito (modo demo)',
        });
      }

      const client = request.supabaseUserClient || getAdminClient();

      // Call database RPC for atomic transition, resolution note, and audit
      const { data, error } = await client.rpc('resolve_alert_rpc', {
        p_alert_id: id,
        p_resolution_notes: body.resolution_notes,
      });

      if (error) {
        throw new BadRequestError(`Fallo al resolver alerta: ${error.message}`);
      }

      return reply.send({
        success: true,
        alert: data,
        message: 'Alerta resuelta correctamente',
      });
    }
  );
}

