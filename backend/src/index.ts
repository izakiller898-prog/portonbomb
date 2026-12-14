import { buildApp } from './app.js';
import { env, isSupabaseConfigured } from './config/env.js';

// Server entry point
const app = buildApp();

async function start() {
  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' });

    console.log(`\n=============================================================`);
    console.log(`🚀 SERVIDOR BACKEND ACTIVO EN http://localhost:${env.PORT}`);
    console.log(`📑 DOCUMENTACIÓN SWAGGER EN  http://localhost:${env.PORT}/docs`);
    console.log(`📡 ESTADO SUPABASE:          ${isSupabaseConfigured() ? '✅ Configurado' : '⚠️ Modo Demo / Variables pendientes'}`);
    console.log(`⚡ SIMULADOR DEMO:           ${env.ENABLE_DEMO_SIMULATOR ? '✅ Habilitado (/api/v1/simulator/send)' : '❌ Deshabilitado'}`);
    console.log(`=============================================================\n`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();

