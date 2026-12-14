import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticateUser } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/roles.js';
import { getAdminClient } from '../../lib/supabase.js';
import { BadRequestError, NotFoundError, ForbiddenError } from '../../lib/errors.js';
import { isSupabaseConfigured } from '../../config/env.js';

const GateCreateSchema = z.object({
  site_id: z.string().uuid(),
  code: z.string().min(2).max(50),
  name: z.string().min(2).max(100),
  location: z.string().max(255).optional(),
  motor_model: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
});

const GateUpdateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  location: z.string().max(255).optional(),
  motor_model: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
  operational_status: z.enum(['normal', 'warning', 'critical', 'offline', 'no_data']).optional(),
});

const ThresholdsUpdateSchema = z.object({
  max_current_amps: z.number().positive().max(50),
  min_voltage_volts: z.number().positive().max(350),
  max_voltage_volts: z.number().positive().max(350),
  max_temperature_celsius: z.number().positive().max(120),
  consecutive_readings_to_alert: z.number().int().min(1).max(20).default(2),
  debounce_seconds: z.number().int().min(0).max(3600).default(30),
  cooldown_seconds: z.number().int().min(0).max(86400).default(300),
});

const AssignmentSchema = z.object({
  profile_id: z.string().uuid(),
  notes: z.string().max(500).optional(),
});

export async function gatesRoutes(fastify: FastifyInstance) {
  /**
   * GET /api/v1/gates
   * List gates with search, site filter, and status filter
   */
  fastify.get(
    '/',
    {
      preHandler: [authenticateUser],
      schema: { description: 'Listar portones supervisados con estado operacional', tags: ['Portones'] },
    },
    async (request, reply) => {
      const user = request.user!;
      const query = request.query as { site_id?: string; status?: string; search?: string };

      if (!isSupabaseConfigured()) {
        return reply.send([
          {
            id: '33333333-3333-3333-3333-333333333331',
            code: 'PORT-001',
            name: '[DEMO] Portón Acceso Principal Vehicular',
            operational_status: 'normal',
            motor_model: 'FAAC 746 ER Z16 (230V, 650W)',
            site: { id: '22222222-2222-2222-2222-222222222221', name: '[DEMO] Sede Central Santiago' },
            device: { id: '44444444-4444-4444-4444-444444444441', device_uid: 'ESP32-PORT-001', status: 'online' },
            assigned_technicians: [{ id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', first_name: 'Ana', last_name: 'Valenzuela' }],
          },
          {
            id: '33333333-3333-3333-3333-333333333332',
            code: 'PORT-002',
            name: '[DEMO] Portón Carga y Descarga Camiones',
            operational_status: 'warning',
            motor_model: 'BFT Deimos Ultra BT A600 (24V, 70W)',
            site: { id: '22222222-2222-2222-2222-222222222222', name: '[DEMO] Planta Logística Pudahuel' },
            device: { id: '44444444-4444-4444-4444-444444444442', device_uid: 'ESP32-PORT-002', status: 'online' },
            assigned_technicians: [{ id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', first_name: 'Ana', last_name: 'Valenzuela' }],
          },
          {
            id: '33333333-3333-3333-3333-333333333333',
            code: 'PORT-003',
            name: '[DEMO] Portón Andén Norte Patio Maniobras',
            operational_status: 'critical',
            motor_model: 'Nice Robus 600 (24V, 515W)',
            site: { id: '22222222-2222-2222-2222-222222222222', name: '[DEMO] Planta Logística Pudahuel' },
            device: { id: '44444444-4444-4444-4444-444444444443', device_uid: 'ESP32-PORT-003', status: 'online' },
            assigned_technicians: [{ id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', first_name: 'Ana', last_name: 'Valenzuela' }],
          },
        ]);
      }

      const client = request.supabaseUserClient || getAdminClient();

      let dbQuery = client
        .from('gates')
        .select(`
          id,
          code,
          name,
          location,
          motor_model,
          notes,
          operational_status,
          is_active,
          created_at,
          site:sites (id, name, timezone),
          installations:device_installations (
            device:devices (id, device_uid, name, status, firmware_version, last_seen_at)
          ),
          assignments:gate_assignments (
            unassigned_at,
            profile:profiles!gate_assignments_profile_id_fkey (id, first_name, last_name, email)
          )
        `)
        .eq('company_id', user.company_id)
        .eq('is_active', true);

      if (query.site_id && query.site_id !== 'undefined' && query.site_id !== 'null' && query.site_id.trim() !== '') {
        dbQuery = dbQuery.eq('site_id', query.site_id.trim());
      }
      if (query.status && query.status !== 'undefined' && query.status !== 'null' && query.status.trim() !== '') {
        dbQuery = dbQuery.eq('operational_status', query.status.trim());
      }
      if (query.search && query.search !== 'undefined' && query.search !== 'null' && query.search.trim() !== '') {
        const cleanSearch = query.search.trim();
        dbQuery = dbQuery.or(`name.ilike.%${cleanSearch}%,code.ilike.%${cleanSearch}%`);
      }

      const { data, error } = await dbQuery.order('code');
      if (error) throw error;

      const formatted = (data || []).map((g: any) => {
        const activeInstallation = (g.installations || []).find((i: any) => i.device);
        const activeTechs = (g.assignments || [])
          .filter((a: any) => a.unassigned_at === null && a.profile)
          .map((a: any) => a.profile);

        return {
          id: g.id,
          code: g.code,
          name: g.name,
          location: g.location,
          motor_model: g.motor_model,
          notes: g.notes,
          operational_status: g.operational_status,
          is_active: g.is_active,
          created_at: g.created_at,
          site: g.site,
          device: activeInstallation?.device || null,
          assigned_technicians: activeTechs,
        };
      });

      return reply.send(formatted);
    }
  );

  /**
   * POST /api/v1/gates
   * Create new gate (Admin only)
   */
  fastify.post(
    '/',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Registrar nuevo portón (Administrador)', tags: ['Portones'] },
    },
    async (request, reply) => {
      const body = GateCreateSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.code(201).send({ id: 'mock-gate-id', ...body, operational_status: 'no_data' });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('gates')
        .insert({
          company_id: user.company_id,
          site_id: body.site_id,
          code: body.code,
          name: body.name,
          location: body.location,
          motor_model: body.motor_model,
          notes: body.notes,
          operational_status: 'no_data',
        })
        .select()
        .single();

      if (error) throw new BadRequestError(error.message);

      // Create initial default thresholds
      await client.from('gate_thresholds').insert({
        company_id: user.company_id,
        gate_id: data.id,
        updated_by: user.id,
      });

      // Audit log
      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'CREATE_GATE',
        entity_type: 'gate',
        entity_id: data.id,
        details: body,
      });

      return reply.code(201).send(data);
    }
  );

  /**
   * GET /api/v1/gates/:id
   * Complete gate details, thresholds, active device, and recent telemetry
   */
  fastify.get(
    '/:id',
    {
      preHandler: [authenticateUser],
      schema: { description: 'Obtener detalle completo de un portón', tags: ['Portones'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({
          id,
          code: 'PORT-003',
          name: '[DEMO] Portón Andén Norte Patio Maniobras',
          operational_status: 'critical',
          motor_model: 'Nice Robus 600 (24V, 515W)',
          site: { id: '22222222-2222-2222-2222-222222222222', name: '[DEMO] Planta Logística Pudahuel' },
          device: { id: '44444444-4444-4444-4444-444444444443', device_uid: 'ESP32-PORT-003', status: 'online' },
          thresholds: {
            max_current_amps: 8.5,
            min_voltage_volts: 198.0,
            max_voltage_volts: 242.0,
            max_temperature_celsius: 58.0,
            consecutive_readings_to_alert: 3,
            debounce_seconds: 20,
            cooldown_seconds: 180,
          },
          assigned_technicians: [{ id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', first_name: 'Ana', last_name: 'Valenzuela' }],
        });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data: gate, error } = await client
        .from('gates')
        .select(`
          *,
          site:sites (*),
          thresholds:gate_thresholds (*),
          installations:device_installations (
            id,
            installed_at,
            removed_at,
            notes,
            device:devices (id, device_uid, name, status, firmware_version, last_seen_at)
          ),
          assignments:gate_assignments (
            id,
            assigned_at,
            unassigned_at,
            notes,
            profile:profiles!gate_assignments_profile_id_fkey (id, first_name, last_name, email, phone)
          )
        `)
        .eq('id', id)
        .eq('company_id', user.company_id)
        .maybeSingle();

      if (error || !gate) throw new NotFoundError('Portón no encontrado o no autorizado');

      const activeInstallation = (gate.installations || []).find((i: any) => i.removed_at === null);
      const activeTechs = (gate.assignments || [])
        .filter((a: any) => a.unassigned_at === null && a.profile)
        .map((a: any) => ({ ...a.profile, assignment_id: a.id, assigned_at: a.assigned_at }));

      return reply.send({
        ...gate,
        active_device: activeInstallation?.device || null,
        installation_history: gate.installations || [],
        assigned_technicians: activeTechs,
        thresholds: Array.isArray(gate.thresholds) ? gate.thresholds[0] : gate.thresholds,
      });
    }
  );

  /**
   * PUT /api/v1/gates/:id
   * Update gate details
   */
  fastify.put(
    '/:id',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Actualizar datos de un portón (Administrador)', tags: ['Portones'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = GateUpdateSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({ id, ...body });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('gates')
        .update(body)
        .eq('id', id)
        .eq('company_id', user.company_id)
        .select()
        .single();

      if (error || !data) throw new NotFoundError('Portón no encontrado');

      // Audit log
      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'UPDATE_GATE',
        entity_type: 'gate',
        entity_id: id,
        details: body,
      });

      return reply.send(data);
    }
  );

  /**
   * DELETE /api/v1/gates/:id
   * Soft delete gate (is_active = false)
   */
  fastify.delete(
    '/:id',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Desactivar lógicamente un portón (Soft delete)', tags: ['Portones'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({ success: true, message: 'Portón desactivado lógicamente (modo demo)' });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { error } = await client
        .from('gates')
        .update({ is_active: false })
        .eq('id', id)
        .eq('company_id', user.company_id);

      if (error) throw new BadRequestError(error.message);

      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'DEACTIVATE_GATE',
        entity_type: 'gate',
        entity_id: id,
      });

      return reply.send({ success: true, message: 'Portón desactivado correctamente' });
    }
  );

  /**
   * PUT /api/v1/gates/:id/thresholds
   * Update gate operational thresholds via transactional RPC
   */
  fastify.put(
    '/:id/thresholds',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Actualizar umbrales y debounce de telemetría de un portón', tags: ['Portones'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = ThresholdsUpdateSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({
          success: true,
          gate_id: id,
          thresholds: body,
          message: 'Umbrales actualizados con éxito (modo demo)',
        });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client.rpc('update_gate_thresholds_rpc', {
        p_gate_id: id,
        p_max_current: body.max_current_amps,
        p_min_voltage: body.min_voltage_volts,
        p_max_voltage: body.max_voltage_volts,
        p_max_temp: body.max_temperature_celsius,
        p_consecutive_readings: body.consecutive_readings_to_alert,
        p_debounce_sec: body.debounce_seconds,
        p_cooldown_sec: body.cooldown_seconds,
      });

      if (error) {
        throw new BadRequestError(`Error al actualizar umbrales: ${error.message}`);
      }

      return reply.send({
        success: true,
        thresholds: data,
        message: 'Umbrales operacionales actualizados y auditados correctamente',
      });
    }
  );

  /**
   * POST /api/v1/gates/:id/assignments
   * Assign technician to gate
   */
  fastify.post(
    '/:id/assignments',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Asignar técnico a un portón', tags: ['Portones'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = AssignmentSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.code(201).send({ success: true, gate_id: id, profile_id: body.profile_id });
      }

      const client = request.supabaseUserClient || getAdminClient();

      // Check if active assignment exists
      const { data: existing } = await client
        .from('gate_assignments')
        .select('id')
        .eq('gate_id', id)
        .eq('profile_id', body.profile_id)
        .is('unassigned_at', null)
        .maybeSingle();

      if (existing) {
        throw new BadRequestError('El técnico ya tiene una asignación activa para este portón');
      }

      const { data, error } = await client
        .from('gate_assignments')
        .insert({
          company_id: user.company_id,
          gate_id: id,
          profile_id: body.profile_id,
          assigned_by: user.id,
          notes: body.notes,
        })
        .select()
        .single();

      if (error) throw new BadRequestError(error.message);

      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'ASSIGN_TECHNICIAN_TO_GATE',
        entity_type: 'gate_assignment',
        entity_id: data.id,
        details: { gate_id: id, profile_id: body.profile_id },
      });

      return reply.code(201).send(data);
    }
  );

  /**
   * DELETE /api/v1/gates/:id/assignments/:profileId
   * Unassign technician from gate
   */
  fastify.delete(
    '/:id/assignments/:profileId',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Retirar asignación de técnico preservando historial', tags: ['Portones'] },
    },
    async (request, reply) => {
      const { id, profileId } = request.params as { id: string; profileId: string };
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({ success: true, message: 'Asignación retirada (modo demo)' });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { error } = await client
        .from('gate_assignments')
        .update({
          unassigned_at: new Date().toISOString(),
          unassigned_by: user.id,
        })
        .eq('gate_id', id)
        .eq('profile_id', profileId)
        .is('unassigned_at', null);

      if (error) throw new BadRequestError(error.message);

      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'UNASSIGN_TECHNICIAN_FROM_GATE',
        entity_type: 'gate',
        entity_id: id,
        details: { gate_id: id, profile_id: profileId },
      });

      return reply.send({ success: true, message: 'Asignación retirada correctamente' });
    }
  );
}

