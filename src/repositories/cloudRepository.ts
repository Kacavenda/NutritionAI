import type { SupabaseClient } from '@supabase/supabase-js';

export type CloudStatus = 'online' | 'unavailable' | 'schema' | 'auth';

export async function checkCloud(db: SupabaseClient, signal: AbortSignal, signedIn: boolean): Promise<CloudStatus> {
  try {
    const result = await db.rpc('nutritionai_status').abortSignal(signal);
    if (result.status === 401 || result.status === 403) return 'auth';
    if (result.status === 404 || (!result.error && result.data !== 'nutritionai-v1')) return 'schema';
    if (result.error) return 'unavailable';
    if (signedIn) {
      const catalog = await db.from('nutrients').select('code').eq('code', 'energy').abortSignal(signal).single();
      if (catalog.status === 401 || catalog.status === 403) return 'auth';
      if (catalog.error || catalog.data?.code !== 'energy') return 'unavailable';
    }
    return 'online';
  } catch {
    return 'unavailable';
  }
}
