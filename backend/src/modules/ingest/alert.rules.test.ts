import { describe, it, expect } from 'vitest';
import { classifyEvent, DEFAULT_LIMITS } from './alert.rules.js';
import { parseFrame } from './frame.codec.js';
import type { EventIngestPayload } from './ingest.schemas.js';

const TS = 1764470400;

function eventFrom(text: string): EventIngestPayload {
  const frame = parseFrame(text);
  if (frame.kind === 'heartbeat') throw new Error('se esperaba telemetría');
  return frame.event;
}

describe('Reglas de alerta', () => {
  it('no genera alerta para una lectura periódica normal', () => {
    expect(classifyEvent(eventFrom(`PB1;T;N1;1;${TS};2214;46;415;-62;100;11`))).toBeNull();
  });

  it('no genera alerta para los códigos normales que usaba el firmware anterior', () => {
    for (const event_type of ['CYCLE_TELEMETRY', 'CYCLE_NORMAL', 'NORMAL_CYCLE', 'HEARTBEAT']) {
      const payload = { ...eventFrom(`PB1;T;N1;1;${TS};2214;46;415;-62;100;11`), event_type };
      expect(classifyEvent(payload)).toBeNull();
    }
  });

  it('detecta sobrecorriente en una lectura periódica y escala a crítica sobre el 125 %', () => {
    expect(classifyEvent(eventFrom(`PB1;T;N1;1;${TS};2214;90;415;-62;100;11`))).toMatchObject({
      alertType: 'OVERCURRENT',
      severity: 'WARNING',
    });
    expect(classifyEvent(eventFrom(`PB1;T;N1;1;${TS};2214;110;415;-62;100;11`))?.severity).toBe('CRITICAL');
  });

  it('usa los umbrales propios del portón', () => {
    const payload = eventFrom(`PB1;T;N1;1;${TS};2214;60;415;-62;100;11`);
    expect(classifyEvent(payload)).toBeNull();
    expect(classifyEvent(payload, { ...DEFAULT_LIMITS, maxCurrent: 5 })?.alertType).toBe('OVERCURRENT');
  });

  it('respeta el código del nodo en eventos críticos y muestra las lecturas', () => {
    const decision = classifyEvent(eventFrom(`PB1;A;N1;1;${TS};0;0;390;-60;88;6;POWER_LOSS`));
    expect(decision).toMatchObject({ alertType: 'POWER_LOSS', severity: 'CRITICAL' });
    expect(decision?.message).toContain('Corte de energía');
    expect(decision?.message).toContain('0.0 V');
  });

  it('detecta baja tensión, sobretensión y sobrecalentamiento', () => {
    expect(classifyEvent(eventFrom(`PB1;T;N1;1;${TS};1850;40;415;-62;100;11`))?.alertType).toBe('UNDERVOLTAGE');
    expect(classifyEvent(eventFrom(`PB1;T;N1;1;${TS};2550;40;415;-62;100;11`))?.alertType).toBe('OVERVOLTAGE');
    expect(classifyEvent(eventFrom(`PB1;T;N1;1;${TS};2214;40;725;-62;100;11`))?.alertType).toBe('OVERHEAT');
  });
});
