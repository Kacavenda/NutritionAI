import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../state/AppProvider';
import { getSupabaseClient, aiEndpoint, publicProjectKey, supabaseConfigStatus } from '../config/supabase';
import { requireOwner, synchronize, transport } from '../sync/engine';
import { operationId } from '../sync/operationId';
import { buildRequest } from './context/buildAIContext';
import { responseSchema } from '../../supabase/functions/_shared/contracts';

type AIContextValue = {
  processing: boolean; session: Session | null; connection: ReturnType<typeof supabaseConfigStatus>;
  error: string | null; send: (text: string, retryId?: string) => Promise<boolean | 'retry'>;
  signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void>; cancel: () => void;
};
const Context = createContext<AIContextValue | null>(null);
export function AIProvider({ children }: React.PropsWithChildren) {
  const app = useApp(); const state = useRef(app.personal);
  useEffect(() => { state.current = app.personal; }, [app.personal]);
  const [session, setSession] = useState<Session | null>(null);
  const user = useRef<string | null>(null);
  const [processing, setProcessing] = useState(false); const [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    const client = getSupabaseClient(); if (!client) return;
    void client.auth.getSession().then(({ data, error }) => { if (error) setError('Prijava nije učitana. Pokušaj ponovo.'); else { user.current = data.session?.user.id ?? null; setSession(data.session); } });
    const { data } = client.auth.onAuthStateChange((_event, next) => { if (user.current !== (next?.user.id ?? null)) active.current?.abort(); user.current = next?.user.id ?? null; setSession(next); });
    const listener = AppState.addEventListener('change', (status) => { if (status === 'active') client.auth.startAutoRefresh(); else client.auth.stopAutoRefresh(); });
    return () => { data.subscription.unsubscribe(); listener.remove(); };
  }, []);
  const signIn = async (email: string, password: string) => {
    const client = getSupabaseClient(); if (!client) throw new Error('Prvo podesi Supabase javne promenljive.');
    const result = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (result.error || !result.data.session) throw new Error('Prijava nije uspela. Proveri nalog, lozinku i vezu.');
    try {
      const { error } = await client.rpc('nutritionai_pull', { p_owner: result.data.session.user.id, p_after: Number.MAX_SAFE_INTEGER });
      if (error) throw new Error('Ovaj nalog nema pristup dnevniku ili baza nije dostupna.');
      await app.applyAI({ type: 'bind_owner', id: result.data.session.user.id });
    }
    catch (error) { await client.auth.signOut(); throw error; }
    setError(null);
  };
  const signOut = async () => { active.current?.abort(); const result = await getSupabaseClient()?.auth.signOut(); if (result?.error) throw new Error('Odjava nije uspela. Pokušaj ponovo.'); };
  const send = useCallback(async (text: string, retryId?: string) => {
    if (active.current) return false;
    const client = getSupabaseClient(); const endpoint = aiEndpoint();
    if (!client || !endpoint) { setError('AI još nije povezan. Otvori AI podešavanja.'); return false; }
    if (state.current.mode !== 'personal') { setError('Otvori svoj dnevnik pre AI razgovora.'); return false; }
    const controller = new AbortController(); active.current = controller; setProcessing(true); setError(null);
    const id = retryId ?? randomUUID(); const timeout = setTimeout(() => controller.abort(), 165_000);
    let started = false;
    try {
      const { data, error } = await client.auth.getSession();
      if (error || !data.session) throw new Error('Prijavi se u AI podešavanjima.');
      const ownerId = data.session.user.id;
      const repo = app.journal;
      if (!repo || state.current.ai.ownerId !== ownerId) throw new Error('Prijavi se na nalog vlasnika dnevnika.');
      // JournalSync pauses while processing. Use the same conflict checks and idempotent
      // operation IDs to include changes from other devices before building the prompt.
      const signal = controller.signal;
      const timeoutSync = setTimeout(() => controller.abort(), 30_000);
      let snapshot;
      try {
        const result = await synchronize(repo, ownerId, transport(client, ownerId, signal), operationId, signal);
        if (result.updated) app.acceptSync(result.updated);
        if (result.conflict) throw new Error('conflict');
        snapshot = result.updated ?? await repo.read();
        requireOwner(snapshot, ownerId);
      } catch (error) {
        if (error instanceof Error && error.message === 'conflict') {
          throw new Error('Razreši različite verzije unosa u Supabase podešavanjima pa pošalji poruku.');
        }
        throw new Error('Ne mogu da osvežim dnevnik iz baze. Proveri vezu i prijavu pa pokušaj ponovo.');
      } finally { clearTimeout(timeoutSync); }
      if (signal.aborted || user.current !== ownerId) throw new Error('Slanje je prekinuto.');
      const request = buildRequest(snapshot, id, text);
      await app.applyAI({ type: 'start_turn', id, text, now: new Date().toISOString() });
      started = true;
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: publicProjectKey(), Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify(request), signal: controller.signal });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(typeof body === 'object' && body && 'error' in body && typeof body.error === 'string' ? body.error : 'AI servis nije dostupan. Pokušaj ponovo.');
      const parsed = responseSchema.safeParse(body);
      if (!parsed.success) throw new Error('AI odgovor nije validan. Podaci nisu promenjeni.');
      if (controller.signal.aborted || user.current !== ownerId) throw new Error('Zahtev je prekinut. Nijedna AI akcija nije primenjena.');
      await app.applyAI({ type: 'receive', id, response: parsed.data, ids: parsed.data.reply.actions.map(() => randomUUID()), now: new Date().toISOString() });
      return true;
    } catch (caught) {
      const message = controller.signal.aborted ? 'Zahtev je prekinut. Možeš pokušati ponovo.' : caught instanceof Error ? caught.message : 'Proveri internet vezu pa pokušaj ponovo.';
      setError(message);
      if (started) {
        try { await app.applyAI({ type: 'fail_turn', id, error: message }); } catch { /* Preserve the original error. */ }
      }
      return started ? 'retry' as const : false;
    } finally { clearTimeout(timeout); active.current = null; setProcessing(false); }
  }, [app]);
  return <Context.Provider value={{ session, processing, error, send, signIn, signOut, connection: supabaseConfigStatus(), cancel: () => active.current?.abort() }}>{children}</Context.Provider>;
}
export function useAI() { const value = useContext(Context); if (!value) throw new Error('AIProvider is missing'); return value; }
