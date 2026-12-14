import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

// Load .env from backend folder or workspace root if present
dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  SUPABASE_URL: z.string().transform((v) => v.trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '')).pipe(z.string().url({
    message: 'SUPABASE_URL debe ser una URL válida (ej: https://tu-proyecto.supabase.co). Consulta el panel de Supabase -> Settings -> API.',
  })).default('https://placeholder.supabase.co'),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1, {
    message: 'SUPABASE_PUBLISHABLE_KEY requerida (clave anon pública).',
  }).default('placeholder-publishable-key'),
  SUPABASE_SECRET_KEY: z.string().min(1, {
    message: 'SUPABASE_SECRET_KEY requerida (clave service_role privada).',
  }).default('placeholder-secret-key'),
  DEVICE_TOKEN_PEPPER: z.string().min(16, {
    message: 'DEVICE_TOKEN_PEPPER debe tener al menos 16 caracteres.',
  }).default('super-secret-default-pepper-for-gate-iot-32chars'),
  APP_TIMEZONE: z.string().default('America/Santiago'),
  DEVICE_OFFLINE_AFTER_SECONDS: z.coerce.number().int().min(60).default(660),
  OFFLINE_CHECK_INTERVAL_SECONDS: z.coerce.number().int().min(10).default(60),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const missing = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
  console.error('\n❌ ERROR CRÍTICO DE CONFIGURACIÓN (.env backend):');
  console.error(missing);
  console.error('\nPor favor configura las variables requeridas en backend/.env (guíate con backend/.env.example).\n');
  if (process.env.NODE_ENV === 'production') {
    process.exit(1);
  }
}

export const env = parsed.success
  ? parsed.data
  : envSchema.parse({
      ...process.env,
      SUPABASE_URL: process.env.SUPABASE_URL || 'https://placeholder.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || 'placeholder-publishable-key',
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || 'placeholder-secret-key',
    });

export const isSupabaseConfigured = () => {
  return (
    env.SUPABASE_URL !== 'https://placeholder.supabase.co' &&
    env.SUPABASE_SECRET_KEY !== 'placeholder-secret-key' &&
    !env.SUPABASE_URL.includes('your-project') &&
    !env.SUPABASE_URL.includes('TU-PROYECTO')
  );
};

