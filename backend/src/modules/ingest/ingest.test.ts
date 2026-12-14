import { describe, it, expect } from 'vitest';
import { EventIngestSchema, HeartbeatSchema } from './ingest.schemas.js';

describe('Contrato de Ingestión ESP32 - Validación de Schemas', () => {
  it('valida exitosamente un payload de telemetría válido', () => {
    const validPayload = {
      schema_version: 1,
      event_id: 'evt-test-123',
      device_uid: 'ESP32-PORT-001',
      event_type: 'OVERCURRENT',
      severity_hint: 'WARNING',
      message: 'Consumo superior al umbral configurado',
      device_recorded_at: '2026-11-07T12:30:00.000Z',
      metrics: {
        voltage: 219.5,
        current: 8.2,
        temperature: 52.1,
        battery_percent: 91,
        wifi_rssi: -61,
      },
      digital_inputs: {
        limit_open: true,
        limit_closed: false,
      },
    };

    const parsed = EventIngestSchema.safeParse(validPayload);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.device_uid).toBe('ESP32-PORT-001');
      expect(parsed.data.metrics.voltage).toBe(219.5);
    }
  });

  it('rechaza un payload con fecha de dispositivo inválida', () => {
    const invalidPayload = {
      schema_version: 1,
      event_id: 'evt-test-123',
      device_uid: 'ESP32-PORT-001',
      event_type: 'OVERCURRENT',
      message: 'Test',
      device_recorded_at: 'fecha-no-iso',
    };

    const parsed = EventIngestSchema.safeParse(invalidPayload);
    expect(parsed.success).toBe(false);
  });

  it('valida exitosamente un heartbeat de dispositivo', () => {
    const heartbeat = {
      firmware_version: 'v1.2.4',
      battery_percent: 95,
      wifi_rssi: -58,
      uptime_seconds: 7200,
    };

    const parsed = HeartbeatSchema.safeParse(heartbeat);
    expect(parsed.success).toBe(true);
  });
});

