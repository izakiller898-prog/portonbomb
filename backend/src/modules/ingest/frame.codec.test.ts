import { describe, it, expect } from 'vitest';
import { parseFrame, FrameError, decodeInputBits, encodeInputBits } from './frame.codec.js';
import { EventIngestSchema, HeartbeatSchema } from './ingest.schemas.js';

const TS = 1764470400;

describe('Trama compacta PB1', () => {
  it('decodifica una lectura periódica T con escalas ×10 y bits de entradas', () => {
    const frame = parseFrame(`PB1;T;ESP32-PORT-001;1532;${TS};2214;46;415;-62;100;11`);

    expect(frame.kind).toBe('telemetry');
    if (frame.kind !== 'telemetry') return;
    expect(frame.seq).toBe(1532);
    expect(frame.event.event_id).toBe(`f${TS}-1532`);
    expect(frame.event.event_type).toBe('OK');
    expect(frame.event.severity_hint).toBe('INFO');
    expect(frame.event.device_recorded_at).toBe('2025-11-30T02:40:00.000Z');
    expect(frame.event.metrics).toEqual({
      voltage: 221.4,
      current: 4.6,
      temperature: 41.5,
      wifi_rssi: -62,
      battery_percent: 100,
    });
    expect(frame.event.digital_inputs).toEqual({
      photocell_clear: true,
      limit_open: true,
      limit_closed: false,
      mains_power: true,
    });
  });

  it('produce un evento que cumple el mismo contrato que el JSON del ESP32', () => {
    const frame = parseFrame(`PB1;A;ESP32-PORT-003;7;${TS};2180;118;585;-70;96;8;OVERCURRENT`);
    if (frame.kind === 'heartbeat') throw new Error('tipo inesperado');
    expect(EventIngestSchema.safeParse(frame.event).success).toBe(true);
    expect(frame.kind).toBe('alert');
    expect(frame.event.event_type).toBe('OVERCURRENT');
    expect(frame.event.severity_hint).toBe('CRITICAL');
    expect(frame.event.metrics.current).toBe(11.8);
  });

  it('decodifica un latido H', () => {
    const frame = parseFrame(`PB1;H;ESP32-PORT-001;9;${TS};v2.0.0;-58;95;86400`);
    expect(frame.kind).toBe('heartbeat');
    if (frame.kind !== 'heartbeat') return;
    expect(frame.uid).toBe('ESP32-PORT-001');
    expect(HeartbeatSchema.safeParse(frame.heartbeat).success).toBe(true);
    expect(frame.heartbeat).toMatchObject({ firmware_version: 'v2.0.0', wifi_rssi: -58, battery_percent: 95, uptime_seconds: 86400 });
  });

  it('acepta campos vacíos como sensor sin lectura', () => {
    const frame = parseFrame(`PB1;T;ESP32-PORT-001;1;${TS};2214;;;-62;;0`);
    if (frame.kind === 'heartbeat') throw new Error('tipo inesperado');
    expect(frame.event.metrics.current).toBeUndefined();
    expect(frame.event.metrics.temperature).toBeUndefined();
    expect(frame.event.metrics.battery_percent).toBeUndefined();
    expect(frame.event.metrics.voltage).toBe(221.4);
  });

  it('pesa mucho menos que el JSON equivalente', () => {
    const text = `PB1;T;ESP32-PORT-001;1532;${TS};2214;46;415;-62;100;11`;
    const frame = parseFrame(text);
    if (frame.kind === 'heartbeat') throw new Error('tipo inesperado');
    expect(text.length).toBeLessThan(60);
    expect(JSON.stringify(frame.event).length).toBeGreaterThan(text.length * 5);
  });

  it.each([
    ['versión desconocida', `PB9;T;ESP32-PORT-001;1;${TS};2214;46;415;-62;100;0`],
    ['tipo desconocido', `PB1;X;ESP32-PORT-001;1;${TS};2214;46;415;-62;100;0`],
    ['campos faltantes', `PB1;T;ESP32-PORT-001;1;${TS};2214;46`],
    ['voltaje fuera de rango', `PB1;T;ESP32-PORT-001;1;${TS};9999;46;415;-62;100;0`],
    ['corriente negativa', `PB1;T;ESP32-PORT-001;1;${TS};2214;-5;415;-62;100;0`],
    ['número no entero', `PB1;T;ESP32-PORT-001;1;${TS};221.4;46;415;-62;100;0`],
    ['fecha anterior a 2023', `PB1;T;ESP32-PORT-001;1;1000;2214;46;415;-62;100;0`],
    ['bits fuera de rango', `PB1;T;ESP32-PORT-001;1;${TS};2214;46;415;-62;100;16`],
    ['UID con caracteres inválidos', `PB1;T;ESP32 PORT<1>;1;${TS};2214;46;415;-62;100;0`],
    ['trama A sin código de falla', `PB1;A;ESP32-PORT-001;1;${TS};2214;46;415;-62;100;0;OK`],
    ['código con inyección', `PB1;A;ESP32-PORT-001;1;${TS};2214;46;415;-62;100;0;DROP TABLE`],
    ['trama vacía', '   '],
    ['trama demasiado larga', `PB1;T;${'A'.repeat(250)}`],
  ])('rechaza %s', (_caso, text) => {
    expect(() => parseFrame(text)).toThrow(FrameError);
  });

  it('rechaza cuerpos que no son texto', () => {
    expect(() => parseFrame({ voltage: 220 })).toThrow(FrameError);
  });

  it('codifica y decodifica los bits de entradas de forma simétrica', () => {
    for (let bits = 0; bits < 16; bits++) {
      expect(encodeInputBits(decodeInputBits(bits))).toBe(bits);
    }
  });
});
