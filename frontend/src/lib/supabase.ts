import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'placeholder-publishable-key';

export const isSupabaseFrontendConfigured = () => {
  return (
    supabaseUrl !== 'https://placeholder.supabase.co' &&
    supabasePublishableKey !== 'placeholder-publishable-key' &&
    !supabaseUrl.includes('your-project')
  );
};

if (!isSupabaseFrontendConfigured() && import.meta.env.DEV) {
  console.warn(
    '\n⚠️ SUPABASE NO CONFIGURADO EN FRONTEND:\n' +
    'Las variables VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en frontend/.env son requeridas para la conexión real.\n' +
    'La plataforma funcionará en Modo Demostración asistido.\n'
  );
}

// Single authorized public browser client
export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

