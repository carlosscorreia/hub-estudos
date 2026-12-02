// Configuração pública do frontend (nunca coloque a chave service_role aqui)
const configExterna = (typeof window !== 'undefined' && window.HUB_CONFIG) || {};

export const CONFIG = {
  SUPABASE_URL: configExterna.SUPABASE_URL || '',
  SUPABASE_ANON_KEY: configExterna.SUPABASE_ANON_KEY || '',
  ADMIN_API_URL:
    configExterna.ADMIN_API_URL ||
    (['localhost', '127.0.0.1'].includes(globalThis.location?.hostname)
      ? 'http://localhost:3000'
      : 'https://hub-estudo-api.onrender.com')
};

export function supabaseConfigurado() {
  return Boolean(CONFIG.SUPABASE_URL.trim() && CONFIG.SUPABASE_ANON_KEY.trim());
}
