import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sessionStorage } from './sessionStorage';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
export function supabaseConfigStatus(): 'unconfigured' | 'invalid' | 'ready' {
  if (!url && !key) return 'unconfigured';
  if (!key?.startsWith('sb_publishable_') || !url) return 'invalid';
  try { if (new URL(url).protocol !== 'https:') return 'invalid'; } catch { return 'invalid'; }
  return 'ready';
}
let client: SupabaseClient | undefined;
// Only public project config is bundled. User JWTs are kept in platform session storage.
export function getSupabaseClient(): SupabaseClient | null {
  if (supabaseConfigStatus() !== 'ready') return null;
  client ??= createClient(url!, key!, { auth: { storage: sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  return client;
}
export function aiEndpoint() {
  return supabaseConfigStatus() === 'ready' && process.env.EXPO_PUBLIC_AI_CHAT_ENABLED === 'true'
    ? `${url}/functions/v1/ai-chat` : null;
}
export function publicProjectKey() { return key ?? ''; }
