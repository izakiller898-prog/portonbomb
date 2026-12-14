import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticateUser } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/roles.js';
import { getAdminClient } from '../../lib/supabase.js';
import { generateDeviceToken } from '../../lib/crypto.js';
import { BadRequestError, NotFoundError } from '../../lib/errors.js';
import { isSupabaseConfigured } from '../../config/env.js';

const DeviceCreateSchema = z.object({
  device_uid: z.string().min(3).max(50),
  name: z.string().min(2).max(100),
  firmware_version: z.string().max(50).optional().default('v1.0.0'),
});

const InstallSchema = z.object({
  gate_id: z.string().uuid(),
  notes: z.string().max(500).optional(),
});

export async function devicesRoutes(fastify: FastifyInstance) {
  /**
   * GET /api/v1/devices
   * List devices with status, firmware, last seen, and current installed gate
   */
  fastify.get(
    '/',
    {
      preHandler: [authenticateUser],
      schema: { description: 'Listar dispositivos IoT ESP32 registrados', tags: ['Dispositivos'] },
    },
    async (request, reply) => {
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send([
          {
            id: '44444444-4444-4444-4444-444444444441',
            device_uid: 'ESP32-PORT-001',
            name: '[DEMO] Nodo ESP32 Acceso Principal',
            status: 'online',
            firmware_version: 'v1.2.4',
            last_seen_at: new Date(Date.now() - 2 * 60000).toISOString(),
            current_gate: { id: '33333333-3333-3333-3333-333333333331', code: 'PORT-001', name: '[DEMO] Portón Acceso Principal Vehicular' },
          },
          {
            id: '44444444-4444-4444-4444-444444444442',
            device_uid: 'ESP32-PORT-002',
            name: '[DEMO] Nodo ESP32 Carga Camiones',
            status: 'online',
            firmware_version: 'v1.2.4',
            last_seen_at: new Date(Date.now() - 60000).toISOString(),
            current_gate: { id: '33333333-3333-3333-3333-333333333332', code: 'PORT-002', name: '[DEMO] Portón Carga y Descarga Camiones' },
          },
          {
            id: '44444444-4444-4444-4444-444444444443',
            device_uid: 'ESP32-PORT-003',
            name: '[DEMO] Nodo ESP32 Andén Norte',
            status: 'online',
            firmware_version: 'v1.2.3',
            last_seen_at: new Date(Date.now() - 30000).toISOString(),
            current_gate: { id: '33333333-3333-3333-3333-333333333333', code: 'PORT-003', name: '[DEMO] Portón Andén Norte Patio Maniobras' },
          },
          {
            id: '44444444-4444-4444-4444-444444444445',
            device_uid: 'ESP32-PORT-005',
            name: '[DEMO] Nodo ESP32 Bodega Oriente',
            status: 'offline',
            firmware_version: 'v1.1.9',
            last_seen_at: new Date(Date.now() - 18 * 3600000).toISOString(),
            current_gate: { id: '33333333-3333-3333-3333-333333333335', code: 'PORT-005', name: '[DEMO] Portón Perimetral Bodega Oriente' },
          },
        ]);
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data: devices, error } = await client
        .from('devices')
        .select(`
          id,
          device_uid,
          name,
          status,
          firmware_version,
          last_seen_at,
          created_at,
          installations:device_installations (
            gate:gates (id, code, name, site:sites (name))
          )
        `)
        .eq('company_id', user.company_id)
        .order('device_uid');

      if (error) throw error;

      const formatted = (devices || []).map((d: any) => {
        const activeInst = (d.installations || []).find((i: any) => i.gate);
        return {
          id: d.id,
          device_uid: d.device_uid,
          name: d.name,
          status: d.status,
          firmware_version: d.firmware_version,
          last_seen_at: d.last_seen_at,
          created_at: d.created_at,
          current_gate: activeInst?.gate || null,
        };
      });

      return reply.send(formatted);
    }
  );

  /**
   * POST /api/v1/devices
   * Register new device
   */
  fastify.post(
    '/',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Registrar nuevo nodo ESP32', tags: ['Dispositivos'] },
    },
    async (request, reply) => {
      const body = DeviceCreateSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.code(201).send({ id: 'mock-dev-id', ...body, status: 'offline' });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('devices')
        .insert({
          company_id: user.company_id,
          device_uid: body.device_uid,
          name: body.name,
          firmware_version: body.firmware_version,
          status: 'offline',
        })
        .select()
        .single();

      if (error) throw new BadRequestError(error.message);

      // Audit log
      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'REGISTER_DEVICE',
        entity_type: 'device',
        entity_id: data.id,
        details: body,
      });

      return reply.code(201).send(data);
    }
  );

  /**
   * POST /api/v1/devices/:id/provision
   * Generates a new unique revocable bearer token for the device.
   * Stores the SHA-256 hash in DB and returns raw token ONCE to the administrator.
   */
  fastify.post(
    '/:id/provision',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Generar credencial revocable para nodo ESP32', tags: ['Dispositivos'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const user = request.user!;

      const { token, hash, hint } = generateDeviceToken();

      if (!isSupabaseConfigured()) {
        return reply.send({
          token,
          hint,
          created_at: new Date().toISOString(),
          warning: 'IMPORTANTE: Guarde este token ahora. Por seguridad, no volverá a mostrarse en texto plano.',
        });
      }

      const admin = getAdminClient();

      // Revoke any previous active tokens for this device
      await admin
        .from('device_tokens')
        .update({ is_revoked: true, revoked_at: new Date().toISOString() })
        .eq('device_id', id)
        .eq('is_revoked', false);

      // Store new token hash
      const { data, error } = await admin
        .from('device_tokens')
        .insert({
          device_id: id,
          token_hash: hash,
          token_hint: hint,
          is_revoked: false,
        })
        .select()
        .single();

      if (error) throw new BadRequestError(error.message);

      // Audit
      await admin.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'PROVISION_DEVICE_TOKEN',
        entity_type: 'device',
        entity_id: id,
        details: { token_hint: hint },
      });

      return reply.send({
        token, // ONLY TIME RETURNED
        hint,
        created_at: data.created_at,
        warning: 'IMPORTANTE: Copie y configure este token en el firmware del ESP32 ahora. No se puede recuperar posteriormente.',
      });
    }
  );

  /**
   * POST /api/v1/devices/:id/install
   * Install device on a gate (closing prior installations)
   */
  fastify.post(
    '/:id/install',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Asociar dispositivo a un portón preservando historial', tags: ['Dispositivos'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = InstallSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send({ success: true, message: 'Dispositivo instalado en portón (modo demo)' });
      }

      const client = request.supabaseUserClient || getAdminClient();
      const now = new Date().toISOString();

      // Close previous installation of this device if open
      await client
        .from('device_installations')
        .update({ removed_at: now, removed_by: user.id })
        .eq('device_id', id)
        .is('removed_at', null);

      // Close previous installation on this gate if open
      await client
        .from('device_installations')
        .update({ removed_at: now, removed_by: user.id })
        .eq('gate_id', body.gate_id)
        .is('removed_at', null);

      // Create new installation
      const { data, error } = await client
        .from('device_installations')
        .insert({
          company_id: user.company_id,
          device_id: id,
          gate_id: body.gate_id,
          installed_at: now,
          installed_by: user.id,
          notes: body.notes,
        })
        .select()
        .single();

      if (error) throw new BadRequestError(error.message);

      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'INSTALL_DEVICE_ON_GATE',
        entity_type: 'device_installation',
        entity_id: data.id,
        details: { device_id: id, gate_id: body.gate_id },
      });

      return reply.send({ success: true, installation: data });
    }
  );
}

