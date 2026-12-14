import type { EventIngestPayload } from './ingest.schemas.js';
import { NORMAL_EVENT_CODES } from './frame.codec.js';

export type Severity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface GateLimits {
  maxCurrent: number;
  minVoltage: number;
  maxVoltage: number;
  maxTemp: number;
}

export interface AlertDecision {
  alertType: string;
  severity: Severity;
  message: string;
}

export const DEFAULT_LIMITS: GateLimits = {
  maxCurrent: 8.0,
  minVoltage: 198.0,
  maxVoltage: 242.0,
  maxTemp: 65.0,
};

export const EVENT_LABELS: Record<string, string> = {
  OVERCURRENT: 'Sobrecorriente en el motor',
  OVERHEAT: 'Sobrecalentamiento del motor',
  UNDERVOLTAGE: 'Caída de tensión',
  OVERVOLTAGE: 'Sobretensión',
  POWER_LOSS: 'Corte de energía de la red',
  OBSTACLE_DETECTED: 'Obstáculo en la fotocélula',
  LIMIT_SWITCH_FAULT: 'Falla en final de carrera',
  SENSOR_FAULT: 'Falla de sensor',
};

export function isNormalEvent(payload: Pick<EventIngestPayload, 'event_type'>): boolean {
  return NORMAL_EVENT_CODES.has(payload.event_type.toUpperCase());
}

function readings(payload: EventIngestPayload): string {
  const { voltage, current, temperature } = payload.metrics;
  const parts = [
    voltage !== undefined ? `${voltage.toFixed(1)} V` : null,
    current !== undefined ? `${current.toFixed(1)} A` : null,
    temperature !== undefined ? `${temperature.toFixed(1)} °C` : null,
  ].filter(Boolean);
  return parts.length ? ` (lecturas: ${parts.join(', ')})` : '';
}

export function classifyEvent(payload: EventIngestPayload, limits: GateLimits = DEFAULT_LIMITS): AlertDecision | null {
  const code = payload.event_type.toUpperCase();

  if (!isNormalEvent(payload) && payload.severity_hint === 'CRITICAL') {
    const label = EVENT_LABELS[code] ?? `Evento ${code}`;
    return { alertType: code, severity: 'CRITICAL', message: `${label} reportado por el nodo${readings(payload)}` };
  }

  const { current, voltage, temperature } = payload.metrics;

  if (current !== undefined && current > limits.maxCurrent) {
    return {
      alertType: 'OVERCURRENT',
      severity: current > limits.maxCurrent * 1.25 ? 'CRITICAL' : 'WARNING',
      message: `Consumo de corriente (${current.toFixed(1)}A) sobrepasa el límite establecido (${limits.maxCurrent.toFixed(1)}A)`,
    };
  }
  if (voltage !== undefined && voltage < limits.minVoltage) {
    return {
      alertType: 'UNDERVOLTAGE',
      severity: voltage < limits.minVoltage * 0.9 ? 'CRITICAL' : 'WARNING',
      message: `Voltaje de alimentación bajo (${voltage.toFixed(1)}V) inferior al límite mínimo (${limits.minVoltage.toFixed(1)}V)`,
    };
  }
  if (voltage !== undefined && voltage > limits.maxVoltage) {
    return {
      alertType: 'OVERVOLTAGE',
      severity: 'CRITICAL',
      message: `Sobretensión detectada (${voltage.toFixed(1)}V) superior al límite máximo (${limits.maxVoltage.toFixed(1)}V)`,
    };
  }
  if (temperature !== undefined && temperature > limits.maxTemp) {
    return {
      alertType: 'OVERHEAT',
      severity: temperature > limits.maxTemp + 10 ? 'CRITICAL' : 'WARNING',
      message: `Temperatura del motor elevada (${temperature.toFixed(1)}°C) supera el umbral permitido (${limits.maxTemp.toFixed(1)}°C)`,
    };
  }
  if (!isNormalEvent(payload) && payload.severity_hint !== 'INFO') {
    const label = EVENT_LABELS[code] ?? `Evento ${code}`;
    return { alertType: code, severity: payload.severity_hint ?? 'WARNING', message: `${label}: ${payload.message}` };
  }
  return null;
}
