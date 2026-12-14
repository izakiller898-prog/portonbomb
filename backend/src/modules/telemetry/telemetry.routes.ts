import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticateUser } from '../../middlewares/auth.js';
import { getAdminClient } from '../../lib/supabase.js';
import { isSupabaseConfigured } from '../../config/env.js';

const TelemetryQuerySchema = z.object({
  gate_id: z.string().uuid().optional(),
  device_id: z.string().uuid().optional(),
  start_date: z.string().datetime().optional(),
  end_date: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
});

export async function telemetryRoutes(fastify: FastifyInstance) {
  /**
   * GET /api/v1/telemetry
   * Query telemetry records for charts and data tables
   */
  fastify.get(
    '/',
    {
      preHandler: [authenticateUser],
      schema: { description: 'Consultar lecturas de telemetría de sensores', tags: ['Telemetría'] },
    },
    async (request, reply) => {
      const user = request.user!;
      const query = TelemetryQuerySchema.parse(request.query);

      if (!isSupabaseConfigured()) {
        const now = Date.now();
        const mockPoints = Array.from({ length: 20 }).map((_, i) => ({
          id: `tel-${i}`,
          voltage: Number((220 + Math.sin(i / 2) * 3 + (Math.random() - 0.5)).toFixed(1)),
          current: Number((4.5 + Math.cos(i / 3) * 2 + (Math.random() - 0.5)).toFixed(2)),
          temperature: Number((38 + i * 0.5 + Math.random()).toFixed(1)),
          battery_percent: 95,
          wifi_rssi: -58 - (i % 5),
          device_recorded_at: new Date(now - (20 - i) * 60000).toISOString(),
          received_at: new Date(now - (20 - i) * 60000 + 200).toISOString(),
        }));
        return reply.send({ data: mockPoints, total: mockPoints.length });
      }

      const client = request.supabaseUserClient || getAdminClient();

      let dbQuery = client
        .from('telemetry')
        .select(`
          id,
          gate_id,
          device_id,
          seq,
          event_code,
          voltage,
          current,
          temperature,
          battery_percent,
          wifi_rssi,
          digital_inputs,
          device_recorded_at,
          received_at,
          gate:gates (code, name),
          device:devices (device_uid)
        `)
        .eq('company_id', user.company_id);

      if (query.gate_id) dbQuery = dbQuery.eq('gate_id', query.gate_id);
      if (query.device_id) dbQuery = dbQuery.eq('device_id', query.device_id);
      if (query.start_date) dbQuery = dbQuery.gte('received_at', query.start_date);
      if (query.end_date) dbQuery = dbQuery.lte('received_at', query.end_date);

      const { data, error } = await dbQuery
        .order('received_at', { ascending: false })
        .limit(query.limit);

      if (error) throw error;

      return reply.send({
        data: (data || []).reverse(), // chronologically ascending for graphing
        total: data?.length || 0,
      });
    }
  );

  /**
   * GET /api/v1/telemetry/export
   * Export telemetry to CSV format with explicit units and timestamps
   */
  fastify.get(
    '/export',
    {
      preHandler: [authenticateUser],
      schema: { description: 'Exportar histórico de telemetría a formato CSV', tags: ['Telemetría'] },
    },
    async (request, reply) => {
      const user = request.user!;
      const query = TelemetryQuerySchema.parse(request.query);

      let rows: any[] = [];

      if (!isSupabaseConfigured()) {
        rows = [
          {
            gate_code: 'PORT-001',
            gate_name: 'Porton Acceso',
            device_uid: 'ESP32-PORT-001',
            voltage: 221.4,
            current: 4.8,
            temperature: 39.2,
            battery_percent: 95,
            wifi_rssi: -58,
            device_recorded_at: new Date().toISOString(),
            received_at: new Date().toISOString(),
          },
        ];
      } else {
        const client = request.supabaseUserClient || getAdminClient();
        let dbQuery = client
          .from('telemetry')
          .select(`
            voltage,
            current,
            temperature,
            battery_percent,
            wifi_rssi,
            device_recorded_at,
            received_at,
            gate:gates (code, name),
            device:devices (device_uid)
          `)
          .eq('company_id', user.company_id);

        if (query.gate_id) dbQuery = dbQuery.eq('gate_id', query.gate_id);
        if (query.device_id) dbQuery = dbQuery.eq('device_id', query.device_id);
        if (query.start_date) dbQuery = dbQuery.gte('received_at', query.start_date);
        if (query.end_date) dbQuery = dbQuery.lte('received_at', query.end_date);

        const { data } = await dbQuery.order('received_at', { ascending: false }).limit(2000);
        rows = (data || []).map((r: any) => ({
          gate_code: r.gate?.code || '',
          gate_name: r.gate?.name || '',
          device_uid: r.device?.device_uid || '',
          voltage: r.voltage ?? '',
          current: r.current ?? '',
          temperature: r.temperature ?? '',
          battery_percent: r.battery_percent ?? '',
          wifi_rssi: r.wifi_rssi ?? '',
          device_recorded_at: r.device_recorded_at,
          received_at: r.received_at,
        }));
      }

      // Build CSV
      const headers = [
        'Codigo_Porton',
        'Nombre_Porton',
        'UID_Dispositivo',
        'Voltaje_V',
        'Corriente_A',
        'Temperatura_C',
        'Bateria_Pct',
        'WiFi_RSSI_dBm',
        'Fecha_Dispositivo_UTC',
        'Fecha_Recepcion_Servidor_UTC',
      ];

      const csvLines = [headers.join(',')];
      for (const row of rows) {
        csvLines.push([
          `"${row.gate_code}"`,
          `"${row.gate_name.replace(/"/g, '""')}"`,
          `"${row.device_uid}"`,
          row.voltage,
          row.current,
          row.temperature,
          row.battery_percent,
          row.wifi_rssi,
          row.device_recorded_at,
          row.received_at,
        ].join(','));
      }

      reply.header('Content-Type', 'text/csv; charset=utf-8');
      reply.header('Content-Disposition', `attachment; filename="telemetria_export_${Date.now()}.csv"`);
      return reply.send(csvLines.join('\n'));
    }
  );
}

