import type { FastifyBaseLogger } from 'fastify';
import { env, isSupabaseConfigured } from '../config/env.js';
import { getAdminClient } from '../lib/supabase.js';

let timer: NodeJS.Timeout | null = null;
let running = false;

export async function checkOfflineDevices(logger?: FastifyBaseLogger): Promise<number> {
  if (!isSupabaseConfigured() || running) {
    return 0;
  }
  running = true;
  try {
    const { data, error } = await getAdminClient().rpc('mark_stale_devices_offline', {
      p_after_seconds: env.DEVICE_OFFLINE_AFTER_SECONDS,
    });
    if (error) {
      logger?.warn({ err: error }, 'No se pudo revisar nodos fuera de línea');
      return 0;
    }
    const count = Number(data ?? 0);
    if (count > 0) {
      logger?.info({ count }, 'Nodos marcados fuera de línea por falta de reporte');
    }
    return count;
  } finally {
    running = false;
  }
}

export function startOfflineMonitor(logger?: FastifyBaseLogger): void {
  if (timer || !isSupabaseConfigured()) {
    return;
  }
  void checkOfflineDevices(logger);
  timer = setInterval(() => void checkOfflineDevices(logger), env.OFFLINE_CHECK_INTERVAL_SECONDS * 1000);
  timer.unref();
}

export function stopOfflineMonitor(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
