import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticateUser } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/roles.js';
import { getAdminClient } from '../../lib/supabase.js';
import { BadRequestError, NotFoundError } from '../../lib/errors.js';
import { isSupabaseConfigured } from '../../config/env.js';

const SiteInputSchema = z.object({
  name: z.string().min(2).max(100),
  address: z.string().max(255).optional(),
  description: z.string().max(500).optional(),
  timezone: z.string().default('America/Santiago'),
});

export async function sitesRoutes(fastify: FastifyInstance) {
  /**
   * GET /api/v1/sites
   * List all company sites with gate count
   */
  fastify.get(
    '/',
    {
      preHandler: [authenticateUser],
      schema: { description: 'Listar sedes de la empresa', tags: ['Sedes'] },
    },
    async (request, reply) => {
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send([
          { id: '22222222-2222-2222-2222-222222222221', name: '[DEMO] Sede Central Santiago', address: 'Av. Providencia 1240', timezone: 'America/Santiago', gates_count: 2 },
          { id: '22222222-2222-2222-2222-222222222222', name: '[DEMO] Planta Logística Pudahuel', address: 'Camino San Pedro 400', timezone: 'America/Santiago', gates_count: 2 },
          { id: '22222222-2222-2222-2222-222222222223', name: '[DEMO] Centro de Distribución Quilicura', address: 'Panamericana Norte Km 14', timezone: 'America/Santiago', gates_count: 2 },
        ]);
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data: sites, error } = await client
        .from('sites')
        .select(`
          id,
          name,
          address,
          description,
          timezone,
          is_active,
          created_at,
          gates (id, operational_status, is_active)
        `)
        .eq('company_id', user.company_id)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;

      const formatted = (sites || []).map((s) => ({
        id: s.id,
        name: s.name,
        address: s.address,
        description: s.description,
        timezone: s.timezone,
        is_active: s.is_active,
        created_at: s.created_at,
        gates_count: (s.gates || []).filter((g: any) => g.is_active).length,
      }));

      return reply.send(formatted);
    }
  );

  /**
   * POST /api/v1/sites
   * Create new site (Admin only)
   */
  fastify.post(
    '/',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Crear nueva sede (Administrador)', tags: ['Sedes'] },
    },
    async (request, reply) => {
      const body = SiteInputSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.code(201).send({ id: 'mock-site-id', ...body, company_id: user.company_id });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('sites')
        .insert({
          company_id: user.company_id,
          name: body.name,
          address: body.address,
          description: body.description,
          timezone: body.timezone,
        })
        .select()
        .single();

      if (error) throw new BadRequestError(error.message);

      // Audit log
      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'CREATE_SITE',
        entity_type: 'site',
        entity_id: data.id,
        details: body,
      });

      return reply.code(201).send(data);
    }
  );

  /**
   * PUT /api/v1/sites/:id
   * Update site (Admin only)
   */
  fastify.put(
    '/:id',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Actualizar sede (Administrador)', tags: ['Sedes'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = SiteInputSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({ id, ...body });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('sites')
        .update({
          name: body.name,
          address: body.address,
          description: body.description,
          timezone: body.timezone,
        })
        .eq('id', id)
        .eq('company_id', user.company_id)
        .select()
        .single();

      if (error || !data) throw new NotFoundError('Sede no encontrada o no autorizada');

      return reply.send(data);
    }
  );
}

