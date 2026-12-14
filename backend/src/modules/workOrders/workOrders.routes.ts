import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticateUser } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/roles.js';
import { getAdminClient } from '../../lib/supabase.js';
import { BadRequestError, NotFoundError } from '../../lib/errors.js';
import { isSupabaseConfigured } from '../../config/env.js';

const WorkOrderCreateSchema = z.object({
  gate_id: z.string().uuid(),
  alert_id: z.string().uuid().optional(),
  assigned_technician_id: z.string().uuid().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  title: z.string().min(3).max(150),
  description: z.string().max(1000).optional(),
});

const WorkOrderUpdateSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assigned_technician_id: z.string().uuid().optional(),
  diagnosis: z.string().max(1000).optional(),
  root_cause: z.string().max(1000).optional(),
  solution: z.string().max(1000).optional(),
  parts_replaced: z.string().max(500).optional(),
});

export async function workOrdersRoutes(fastify: FastifyInstance) {
  /**
   * GET /api/v1/work-orders
   * List work orders
   */
  fastify.get(
    '/',
    {
      preHandler: [authenticateUser],
      schema: { description: 'Listar órdenes de trabajo operativas', tags: ['Órdenes de Trabajo'] },
    },
    async (request, reply) => {
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send([
          {
            id: 'wo-001',
            order_number: 'OT-2026-0042',
            title: '[DEMO] Reparación de sobreesfuerzo mecánico en Andén Norte',
            status: 'IN_PROGRESS',
            priority: 'HIGH',
            created_at: new Date(Date.now() - 24 * 60000).toISOString(),
            gate: { id: '33333333-3333-3333-3333-333333333333', code: 'PORT-003', name: '[DEMO] Portón Andén Norte Patio Maniobras' },
            assigned_technician: { id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', first_name: 'Ana', last_name: 'Valenzuela' },
          },
          {
            id: 'wo-002',
            order_number: 'OT-2026-0041',
            title: '[DEMO] Mantenimiento preventivo y verificación de caída de tensión',
            status: 'COMPLETED',
            priority: 'MEDIUM',
            created_at: new Date(Date.now() - 24 * 3600000).toISOString(),
            gate: { id: '33333333-3333-3333-3333-333333333331', code: 'PORT-001', name: '[DEMO] Portón Acceso Principal Vehicular' },
            assigned_technician: { id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', first_name: 'Ana', last_name: 'Valenzuela' },
          },
        ]);
      }

      const client = request.supabaseUserClient || getAdminClient();

      let dbQuery = client
        .from('work_orders')
        .select(`
          id,
          order_number,
          gate_id,
          alert_id,
          assigned_technician_id,
          status,
          priority,
          title,
          description,
          diagnosis,
          root_cause,
          solution,
          parts_replaced,
          started_at,
          completed_at,
          created_at,
          gate:gates (id, code, name),
          alert:alerts (id, alert_type, severity),
          assigned_technician:profiles!work_orders_assigned_technician_id_fkey (id, first_name, last_name, email)
        `)
        .eq('company_id', user.company_id)
        .order('created_at', { ascending: false });

      if (user.role === 'technician') {
        dbQuery = dbQuery.eq('assigned_technician_id', user.id);
      }

      const { data, error } = await dbQuery;
      if (error) throw error;

      return reply.send(data || []);
    }
  );

  /**
   * POST /api/v1/work-orders
   * Create work order (Admin only)
   */
  fastify.post(
    '/',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Generar orden de trabajo para mantenimiento (Administrador)', tags: ['Órdenes de Trabajo'] },
    },
    async (request, reply) => {
      const body = WorkOrderCreateSchema.parse(request.body);
      const user = request.user!;

      const orderNumber = `OT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      if (!isSupabaseConfigured()) {
        return reply.code(201).send({ id: 'mock-wo-id', order_number: orderNumber, ...body, status: 'OPEN' });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('work_orders')
        .insert({
          company_id: user.company_id,
          order_number: orderNumber,
          gate_id: body.gate_id,
          alert_id: body.alert_id,
          assigned_technician_id: body.assigned_technician_id,
          priority: body.priority,
          title: body.title,
          description: body.description,
          status: 'OPEN',
          created_by: user.id,
        })
        .select()
        .single();

      if (error) throw new BadRequestError(error.message);

      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'CREATE_WORK_ORDER',
        entity_type: 'work_order',
        entity_id: data.id,
        details: { order_number: orderNumber, gate_id: body.gate_id },
      });

      return reply.code(201).send(data);
    }
  );

  /**
   * PUT /api/v1/work-orders/:id
   * Update work order progress, root cause, and solution
   */
  fastify.put(
    '/:id',
    {
      preHandler: [authenticateUser, requireRole(['admin', 'technician'])],
      schema: { description: 'Actualizar estado, diagnóstico y resolución de orden de trabajo', tags: ['Órdenes de Trabajo'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = WorkOrderUpdateSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({ id, ...body });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const updateData: Record<string, any> = { ...body };
      if (body.status === 'IN_PROGRESS') {
        updateData.started_at = new Date().toISOString();
      } else if (body.status === 'COMPLETED') {
        updateData.completed_at = new Date().toISOString();
      }

      const { data, error } = await client
        .from('work_orders')
        .update(updateData)
        .eq('id', id)
        .eq('company_id', user.company_id)
        .select()
        .single();

      if (error || !data) throw new NotFoundError('Orden de trabajo no encontrada');

      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'UPDATE_WORK_ORDER',
        entity_type: 'work_order',
        entity_id: id,
        details: body,
      });

      return reply.send(data);
    }
  );
}

