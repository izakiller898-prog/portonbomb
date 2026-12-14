import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';

const TOKEN = 'devtok_demo_port001_secretkey';
const TS = Math.floor(Date.now() / 1000);

let app: FastifyInstance;

beforeAll(async () => {
  process.env.SUPABASE_URL = 'https://placeholder.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'placeholder-secret-key';
  process.env.LOG_LEVEL = 'fatal';
  const { buildApp } = await import('../../app.js');
  app = buildApp();
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

function sendFrame(body: string, token: string | null = TOKEN) {
  return app.inject({
    method: 'POST',
    url: '/api/v1/ingest/frame',
    headers: {
      'content-type': 'text/plain',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    payload: body,
  });
}

describe('POST /api/v1/ingest/frame (modo sin Supabase)', () => {
  it('acepta una lectura periódica válida', async () => {
    const res = await sendFrame(`PB1;T;ESP32-PORT-001;1;${TS};2214;46;415;-62;100;11`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ accepted: true, duplicate: false, alert_generated: false, seq: 1 });
  });

  it('marca como alerta un evento crítico A', async () => {
    const res = await sendFrame(`PB1;A;ESP32-PORT-001;2;${TS};2180;118;585;-70;96;8;OVERCURRENT`);
    expect(res.statusCode).toBe(200);
    expect(res.json().alert_generated).toBe(true);
  });

  it('acepta un latido H', async () => {
    const res = await sendFrame(`PB1;H;ESP32-PORT-001;3;${TS};v2.0.0;-58;95;600`);
    expect(res.statusCode).toBe(200);
    expect(res.json().accepted).toBe(true);
  });

  it('responde 401 sin token', async () => {
    const res = await sendFrame(`PB1;T;ESP32-PORT-001;1;${TS};2214;46;415;-62;100;11`, null);
    expect(res.statusCode).toBe(401);
  });

  it('responde 400 si la trama es de otro dispositivo distinto al del token', async () => {
    const res = await sendFrame(`PB1;T;ESP32-PORT-009;1;${TS};2214;46;415;-62;100;11`);
    expect(res.statusCode).toBe(400);
  });

  it('responde 400 ante una trama malformada sin exponer detalles internos', async () => {
    const res = await sendFrame('PB1;T;ESP32-PORT-001;abc');
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toMatch(/^Trama inválida/);
    expect(res.body).not.toMatch(/stack|at Object\./);
  });

  it('rechaza cuerpos que superan el límite de tamaño', async () => {
    const res = await sendFrame('PB1;T;' + 'A'.repeat(1000));
    expect(res.statusCode).toBe(413);
  });

  it('sigue aceptando el JSON original en /ingest/events', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/ingest/events',
      headers: { authorization: `Bearer ${TOKEN}` },
      payload: {
        event_id: 'json-1',
        device_uid: 'ESP32-PORT-001',
        event_type: 'CYCLE_TELEMETRY',
        severity_hint: 'INFO',
        message: 'Lectura JSON',
        device_recorded_at: new Date().toISOString(),
        metrics: { voltage: 221.4, current: 4.6 },
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().alert_generated).toBe(false);
  });
});
