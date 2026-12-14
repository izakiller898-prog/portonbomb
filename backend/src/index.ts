import { buildApp } from './app.js';
import { env, isSupabaseConfigured } from './config/env.js';
import { startOfflineMonitor, stopOfflineMonitor } from './jobs/offlineMonitor.js';

// Server entry point
const app = buildApp();

async function start() {
  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' });

    console.log(`\n=============================================================`);
    console.log(`🚀 SERVIDOR BACKEND ACTIVO EN http://localhost:${env.PORT}`);
    console.log(`📑 DOCUMENTACIÓN SWAGGER EN  http://localhost:${env.PORT}/docs`);
    console.log(`📡 ESTADO SUPABASE:          ${isSupabaseConfigured() ? '✅ Configurado' : '⚠️ Modo Demo / Variables pendientes'}`);
    console.log(`📶 NODO FUERA DE LÍNEA TRAS: ${env.DEVICE_OFFLINE_AFTER_SECONDS} s sin reportar (revisión cada ${env.OFFLINE_CHECK_INTERVAL_SECONDS} s)`);
    console.log(`=============================================================\n`);
    startOfflineMonitor(app.log);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    stopOfflineMonitor();
    await app.close();
    process.exit(0);
  });
}

start();

