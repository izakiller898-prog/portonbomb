import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env, isSupabaseConfigured } from '../config/env.js';

let adminClientInstance: SupabaseClient | null = null;

/**
 * Returns the Supabase Admin client with Service Role privileges.
 * STRICTLY restricted to backend services (device auth, token lookup, background cron/offline checks).
 * Never expose or return this client to the frontend.
 */
export function getAdminClient(): SupabaseClient {
  if (!adminClientInstance) {
    adminClientInstance = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClientInstance;
}

/**
 * Creates a scoped Supabase client acting with the authenticated user's JWT.
 * Ensures PostgreSQL Row Level Security (RLS) is applied on every database operation.
 */
export function getUserClient(accessToken: string): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

/**
 * Health check to verify database connectivity without leaking credentials.
 */
export async function checkSupabaseConnection(): Promise<{
  connected: boolean;
  message: string;
  latencyMs?: number;
}> {
  if (!isSupabaseConfigured()) {
    return {
      connected: false,
      message: 'Supabase no configurado en backend/.env (valores por defecto o incompletos)',
    };
  }

  const start = Date.now();
  try {
    const client = getAdminClient();
    const { error } = await client.from('companies').select('id').limit(1);
    const latencyMs = Date.now() - start;

    if (error && error.code !== 'PGRST116') {
      return {
        connected: false,
        message: `Error de conexión a Supabase: ${error.message} (código: ${error.code})`,
        latencyMs,
      };
    }

    return {
      connected: true,
      message: 'Conexión a Supabase establecida correctamente',
      latencyMs,
    };
  } catch (err: any) {
    return {
      connected: false,
      message: `Fallo al conectar con Supabase: ${err.message || String(err)}`,
      latencyMs: Date.now() - start,
    };
  }
}

