import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticateUser } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/roles.js';
import { getAdminClient } from '../../lib/supabase.js';
import { isSupabaseConfigured } from '../../config/env.js';

const AuditQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
  entity_type: z.string().optional(),
  action: z.string().optional(),
  start_date: z.string().datetime().optional(),
  end_date: z.string().datetime().optional(),
});

export async function auditRoutes(fastify: FastifyInstance) {
  /**
   * GET /api/v1/audit-logs
   * Immutable audit trail (Admin & Auditor only)
   */
  fastify.get(
    '/',
    {
      preHandler: [authenticateUser, requireRole(['admin', 'auditor'])],
      schema: { description: 'Consultar bitácora inmutable de auditoría del sistema', tags: ['Auditoría'] },
    },
    async (request, reply) => {
      const user = request.user!;
      const query = AuditQuerySchema.parse(request.query);

      if (!isSupabaseConfigured()) {
        return reply.send({
          data: [
            {
              id: 'audit-001',
              action: 'UPDATE_THRESHOLDS',
              entity_type: 'gate_thresholds',
              entity_id: '33333333-3333-3333-3333-333333333333',
              details: { max_current_amps: 8.5, max_temperature_celsius: 58.0 },
              ip_address: '192.168.1.100',
              created_at: new Date(Date.now() - 20 * 86400000).toISOString(),
              user: { first_name: 'Carlos', last_name: 'Mendoza', email: 'admin@protec-demo.cl' },
            },
            {
              id: 'audit-002',
              action: 'RESOLVE_ALERT',
              entity_type: 'alert',
              entity_id: '55555555-5555-5555-5555-555555555553',
              details: { resolution_notes: 'Se verificó conexión del tablero general...' },
              ip_address: '190.161.42.10',
              created_at: new Date(Date.now() - 86400000).toISOString(),
              user: { first_name: 'Ana', last_name: 'Valenzuela', email: 'tecnico@protec-demo.cl' },
            },
          ],
          pagination: {
            page: query.page,
            limit: query.limit,
            total: 2,
            total_pages: 1,
          },
        });
      }

      const client = request.supabaseUserClient || getAdminClient();

      let dbQuery = client
        .from('audit_logs')
        .select(`
          id,
          action,
          entity_type,
          entity_id,
          details,
          ip_address,
          user_agent,
          correlation_id,
          created_at,
          user:profiles (id, first_name, last_name, email, role)
        `, { count: 'exact' })
        .eq('company_id', user.company_id);

      if (query.entity_type) dbQuery = dbQuery.eq('entity_type', query.entity_type);
      if (query.action) dbQuery = dbQuery.eq('action', query.action);
      if (query.start_date) dbQuery = dbQuery.gte('created_at', query.start_date);
      if (query.end_date) dbQuery = dbQuery.lte('created_at', query.end_date);

      const from = (query.page - 1) * query.limit;
      const to = from + query.limit - 1;

      const { data, count, error } = await dbQuery
        .order('created_at', { ascending: false })
        .range(from, to);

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
}

