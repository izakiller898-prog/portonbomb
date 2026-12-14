import { describe, it, expect } from 'vitest';
import { formatDate, formatRelativeTime, getStatusConfig, getSeverityConfig } from './utils';

describe('Frontend Utils - Formateadores y Configuración Visual', () => {
  it('formatea fechas ISO a formato legible local de Chile', () => {
    const iso = '2026-11-07T12:30:00.000Z';
    const formatted = formatDate(iso);
    expect(formatted).toBeDefined();
    expect(formatted).toContain('2026');
  });

  it('retorna guión para fechas nulas o indefinidas', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
  });

  it('entrega configuración visual accesible de estados operacionales con texto no dependiente solo de color', () => {
    const normal = getStatusConfig('normal');
    expect(normal.label).toBe('Normal');

    const critical = getStatusConfig('critical');
    expect(critical.label).toBe('Crítico / Falla');

    const warning = getStatusConfig('warning');
    expect(warning.label).toBe('Advertencia');

    const offline = getStatusConfig('offline');
    expect(offline.label).toBe('Fuera de Línea');

    const noData = getStatusConfig('no_data');
    expect(noData.label).toBe('Sin Datos');
  });

  it('entrega configuración visual de severidad de alertas', () => {
    const crit = getSeverityConfig('CRITICAL');
    expect(crit.label).toBe('Crítica');

    const warn = getSeverityConfig('WARNING');
    expect(warn.label).toBe('Advertencia');

    const info = getSeverityConfig('INFO');
    expect(info.label).toBe('Informativa');
  });
});

