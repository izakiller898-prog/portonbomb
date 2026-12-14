import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format ISO date string into readable Chilean/Latin American date and time
 */
export function formatDate(isoString: string | null | undefined, includeSeconds = false): string {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: includeSeconds ? '2-digit' : undefined,
    });
  } catch {
    return isoString;
  }
}

/**
 * Format relative time (e.g. "hace 5 minutos")
 */
export function formatRelativeTime(isoString: string | null | undefined): string {
  if (!isoString) return 'Sin registro';
  try {
    const d = new Date(isoString);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);

    if (diffSec < 60) return 'hace unos segundos';
    if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)} min`;
    if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)} h`;
    return `hace ${Math.floor(diffSec / 86400)} d`;
  } catch {
    return '—';
  }
}

/**
 * Maps operational status to Spanish labels and colors
 */
export function getStatusConfig(status: string) {
  switch (status) {
    case 'normal':
      return {
        label: 'Normal',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        dotClass: 'bg-emerald-500',
      };
    case 'warning':
      return {
        label: 'Advertencia',
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
        dotClass: 'bg-amber-500',
      };
    case 'critical':
      return {
        label: 'Crítico / Falla',
        badgeClass: 'bg-red-100 text-red-800 border-red-300',
        dotClass: 'bg-red-500',
      };
    case 'offline':
      return {
        label: 'Fuera de Línea',
        badgeClass: 'bg-slate-200 text-slate-700 border-slate-300',
        dotClass: 'bg-slate-500',
      };
    case 'no_data':
    default:
      return {
        label: 'Sin Datos',
        badgeClass: 'bg-zinc-100 text-zinc-600 border-zinc-300',
        dotClass: 'bg-zinc-400',
      };
  }
}

/**
 * Maps alert severity to Spanish labels and colors
 */
export function getSeverityConfig(severity: string) {
  switch (severity) {
    case 'CRITICAL':
      return {
        label: 'Crítica',
        badgeClass: 'bg-red-100 text-red-800 border-red-300 font-semibold',
      };
    case 'WARNING':
      return {
        label: 'Advertencia',
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 font-medium',
      };
    case 'INFO':
    default:
      return {
        label: 'Informativa',
        badgeClass: 'bg-blue-100 text-blue-800 border-blue-300 font-medium',
      };
  }
}

/**
 * Maps alert lifecycle status to Spanish labels
 */
export function getAlertStatusConfig(status: string) {
  switch (status) {
    case 'OPEN':
      return {
        label: 'Pendiente',
        badgeClass: 'bg-red-50 text-red-700 border-red-200 font-semibold',
      };
    case 'ACKNOWLEDGED':
      return {
        label: 'En Atención',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 font-semibold',
      };
    case 'RESOLVED':
      return {
        label: 'Resuelta',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold',
      };
    default:
      return {
        label: status,
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

