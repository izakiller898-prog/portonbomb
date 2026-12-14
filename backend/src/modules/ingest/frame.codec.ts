import type { EventIngestPayload, HeartbeatPayload } from './ingest.schemas.js';

export const FRAME_VERSION = 'PB1';
export const FRAME_MAX_LENGTH = 200;

export const NORMAL_EVENT_CODES = new Set([
  'OK',
  'NORMAL_CYCLE',
  'CYCLE_NORMAL',
  'CYCLE_TELEMETRY',
  'PERIODIC',
  'HEARTBEAT',
]);

export const DIGITAL_INPUT_BITS = [
  'photocell_clear',
  'limit_open',
  'limit_closed',
  'mains_power',
] as const;

export class FrameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FrameError';
  }
}

export type ParsedFrame =
  | {
      kind: 'telemetry' | 'alert';
      uid: string;
      seq: number;
      raw: string;
      event: EventIngestPayload;
    }
  | {
      kind: 'heartbeat';
      uid: string;
      seq: number;
      raw: string;
      heartbeat: HeartbeatPayload & { uptime_seconds?: number };
    };

const UID_RE = /^[A-Za-z0-9_-]{1,100}$/;
const CODE_RE = /^[A-Z][A-Z0-9_]{1,49}$/;
const FIRMWARE_RE = /^[A-Za-z0-9._-]{1,50}$/;
const MIN_TS = 1_700_000_000;
const MAX_TS = 4_102_444_800;

function intField(value: string, name: string, min: number, max: number): number {
  if (!/^-?\d+$/.test(value)) {
    throw new FrameError(`Campo '${name}' debe ser un entero (recibido '${value}')`);
  }
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    throw new FrameError(`Campo '${name}' fuera de rango [${min}, ${max}] (recibido ${value})`);
  }
  return n;
}

function optionalInt(value: string, name: string, min: number, max: number): number | undefined {
  return value === '' ? undefined : intField(value, name, min, max);
}

function scaled(value: string, name: string, min: number, max: number): number | undefined {
  const n = optionalInt(value, name, min * 10, max * 10);
  return n === undefined ? undefined : n / 10;
}

export function decodeInputBits(bits: number): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  DIGITAL_INPUT_BITS.forEach((name, i) => {
    result[name] = (bits & (1 << i)) !== 0;
  });
  return result;
}

export function encodeInputBits(inputs: Partial<Record<(typeof DIGITAL_INPUT_BITS)[number], boolean>>): number {
  return DIGITAL_INPUT_BITS.reduce((acc, name, i) => (inputs[name] ? acc | (1 << i) : acc), 0);
}

export function parseFrame(input: unknown): ParsedFrame {
  if (typeof input !== 'string') {
    throw new FrameError('La trama debe enviarse como texto plano (Content-Type: text/plain)');
  }
  const raw = input.trim();
  if (raw.length === 0) {
    throw new FrameError('Trama vacía');
  }
  if (raw.length > FRAME_MAX_LENGTH) {
    throw new FrameError(`Trama demasiado larga (${raw.length} > ${FRAME_MAX_LENGTH} caracteres)`);
  }

  const f = raw.split(';');
  if (f[0] !== FRAME_VERSION) {
    throw new FrameError(`Versión de trama no soportada: '${f[0]}' (se espera ${FRAME_VERSION})`);
  }

  const type = f[1];
  const uid = f[2] ?? '';
  if (!UID_RE.test(uid)) {
    throw new FrameError('UID de dispositivo inválido');
  }
  const seq = intField(f[3] ?? '', 'seq', 0, 2_147_483_647);
  const ts = intField(f[4] ?? '', 'ts', MIN_TS, MAX_TS);
  const recordedAt = new Date(ts * 1000).toISOString();

  if (type === 'H') {
    if (f.length !== 9) {
      throw new FrameError(`Latido debe tener 9 campos (recibidos ${f.length})`);
    }
    const firmware = f[5];
    if (firmware !== '' && !FIRMWARE_RE.test(firmware)) {
      throw new FrameError('Versión de firmware inválida');
    }
    return {
      kind: 'heartbeat',
      uid,
      seq,
      raw,
      heartbeat: {
        firmware_version: firmware || undefined,
        wifi_rssi: optionalInt(f[6], 'rssi', -120, 0),
        battery_percent: optionalInt(f[7], 'bat', 0, 100),
        uptime_seconds: optionalInt(f[8], 'uptime', 0, 2_147_483_647),
        device_recorded_at: recordedAt,
      },
    };
  }

  if (type !== 'T' && type !== 'A') {
    throw new FrameError(`Tipo de trama desconocido: '${type}' (use T, A o H)`);
  }

  const expected = type === 'A' ? 12 : 11;
  if (f.length !== expected && !(type === 'T' && f.length === 12)) {
    throw new FrameError(`Trama ${type} debe tener ${expected} campos (recibidos ${f.length})`);
  }

  const code = type === 'A' ? f[11] : f[11] || 'OK';
  if (!CODE_RE.test(code)) {
    throw new FrameError(`Código de evento inválido: '${code}'`);
  }
  if (type === 'A' && NORMAL_EVENT_CODES.has(code)) {
    throw new FrameError(`Una trama A debe traer un código de falla, no '${code}'`);
  }

  const bits = intField(f[10], 'bits', 0, 15);
  const isAlert = type === 'A';

  const event: EventIngestPayload = {
    schema_version: 1,
    event_id: `f${ts}-${seq}`,
    device_uid: uid,
    event_type: code,
    severity_hint: isAlert ? 'CRITICAL' : 'INFO',
    message: isAlert ? `Evento crítico reportado por el nodo: ${code}` : 'Lectura periódica del nodo',
    device_recorded_at: recordedAt,
    metrics: {
      voltage: scaled(f[5], 'voltaje', 0, 500),
      current: scaled(f[6], 'corriente', 0, 100),
      temperature: scaled(f[7], 'temperatura', -40, 150),
      wifi_rssi: optionalInt(f[8], 'rssi', -120, 0),
      battery_percent: optionalInt(f[9], 'bat', 0, 100),
    },
    digital_inputs: decodeInputBits(bits),
  };

  return { kind: isAlert ? 'alert' : 'telemetry', uid, seq, raw, event };
}
