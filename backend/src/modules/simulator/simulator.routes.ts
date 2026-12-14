import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { authenticateUser } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/roles.js';
import { ingestService } from '../ingest/ingest.service.js';
import { ForbiddenError, NotFoundError, BadRequestError } from '../../lib/errors.js';
import { getAdminClient } from '../../lib/supabase.js';
import { EventIngestPayload } from '../ingest/ingest.schemas.js';

const SimulatorTriggerSchema = z.object({
  device_uid: z.string(),
  scenario: z.enum([
    'NORMAL_CYCLE',
    'OVERCURRENT_CRITICAL',
    'OVERCURRENT_WARNING',
    'OVERHEAT_WARNING',
    'UNDERVOLTAGE_WARNING',
    'OBSTACLE_DETECTED',
    'HEARTBEAT',
  ]),
});

export async function simulatorRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/send',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: {
        description: 'Simulador de eventos IoT para desarrollo y demostraciones guiadas',
        tags: ['Simulador'],
      },
    },
    async (request, reply) => {
      if (!env.ENABLE_DEMO_SIMULATOR) {
        throw new ForbiddenError('El simulador de eventos está deshabilitado en esta instancia');
      }

      const parseResult = SimulatorTriggerSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new BadRequestError('Parámetros de simulación inválidos', parseResult.error.format());
      }

      const { device_uid, scenario } = parseResult.data;
      const admin = getAdminClient();

      // Look up device
      const { data: device, error: devError } = await admin
        .from('devices')
        .select('id, company_id, device_uid, name')
        .eq('device_uid', device_uid)
        .maybeSingle();

      if (devError || !device) {
        throw new NotFoundError(`Dispositivo no encontrado con UID: ${device_uid}`);
      }

      // Ensure device belongs to current admin's company
      if (device.company_id !== request.user!.company_id) {
        throw new ForbiddenError('El dispositivo no pertenece a su empresa');
      }

      const now = new Date();
      const eventId = `sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      if (scenario === 'HEARTBEAT') {
        const heartbeatResult = await ingestService.processHeartbeat(device, {
          firmware_version: 'v1.2.4-sim',
          battery_percent: Math.floor(80 + Math.random() * 20),
          wifi_rssi: -55 - Math.floor(Math.random() * 20),
          uptime_seconds: 3600 * 24,
          device_recorded_at: now.toISOString(),
        });
        return reply.send({ success: true, scenario, result: heartbeatResult });
      }

      // Generate scenario specific metrics
      let eventType = 'NORMAL_CYCLE';
      let message = 'Ciclo de apertura y cierre completado normalmente';
      let severityHint: 'INFO' | 'WARNING' | 'CRITICAL' = 'INFO';
      let metrics: EventIngestPayload['metrics'] = {
        voltage: 220.5,
        current: 4.8,
        temperature: 42.0,
        battery_percent: 95,
        wifi_rssi: -60,
      };

      switch (scenario) {
        case 'NORMAL_CYCLE':
          eventType = 'NORMAL_CYCLE';
          message = 'Ciclo normal de operación ejecutado en 14.2 segundos';
          metrics = { voltage: 221.2, current: 4.5, temperature: 41.5, wifi_rssi: -58 };
          break;

        case 'OVERCURRENT_CRITICAL':
          eventType = 'OVERCURRENT';
          severityHint = 'CRITICAL';
          message = 'Consumo de 11.2A supera severamente el umbral operativo';
          metrics = { voltage: 216.0, current: 11.2, temperature: 63.5, wifi_rssi: -62 };
          break;

        case 'OVERCURRENT_WARNING':
          eventType = 'OVERCURRENT';
          severityHint = 'WARNING';
          message = 'Alza leve en consumo de corriente (8.7A)';
          metrics = { voltage: 219.0, current: 8.7, temperature: 52.0, wifi_rssi: -60 };
          break;

        case 'OVERHEAT_WARNING':
          eventType = 'OVERHEAT';
          severityHint = 'WARNING';
          message = 'Temperatura de bobinado elevada tras ciclos reiterados (68.4°C)';
          metrics = { voltage: 220.0, current: 6.9, temperature: 68.4, wifi_rssi: -61 };
          break;

        case 'UNDERVOLTAGE_WARNING':
          eventType = 'UNDERVOLTAGE';
          severityHint = 'WARNING';
          message = 'Caída transitoria de voltaje a 192V detectada en línea';
          metrics = { voltage: 192.1, current: 5.8, temperature: 43.0, wifi_rssi: -59 };
          break;

        case 'OBSTACLE_DETECTED':
          eventType = 'SENSOR_OBSTACLE';
          severityHint = 'WARNING';
          message = 'Haz infrarrojo de seguridad interrumpido durante maniobra de cierre';
          metrics = { voltage: 221.0, current: 3.8, temperature: 40.0, wifi_rssi: -63 };
          break;
      }

      const payload: EventIngestPayload = {
        schema_version: 1,
        event_id: eventId,
        device_uid: device.device_uid,
        event_type: eventType,
        severity_hint: severityHint,
        message,
        device_recorded_at: now.toISOString(),
        metrics,
        digital_inputs: {
          limit_open: scenario === 'NORMAL_CYCLE',
          limit_closed: false,
          beam_interrupted: scenario === 'OBSTACLE_DETECTED',
        },
      };

      // Calls the EXACT SAME ingestion service as a real ESP32 device
      const result = await ingestService.processEvent(device, payload);

      return reply.code(200).send({
        success: true,
        scenario,
        generated_event: payload,
        ingestion_result: result,
      });
    }
  );
}

