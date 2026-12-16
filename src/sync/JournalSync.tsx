import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { useApp } from '../state/AppProvider';
import { useAI } from '../ai/AIProvider';
import { getSupabaseClient } from '../config/supabase';
import { type Conflict, type Decision, synchronize, transport } from './engine';

type Progress = {
  state: 'inactive' | 'pending' | 'running' | 'saved' | 'offline' | 'denied' | 'conflict';
  conflict?: Conflict;
  savedAt?: number;
};
const Context = createContext<Progress & { retry: (choice?: Decision) => void }>({ state:'inactive',retry:()=>{} });
export const useJournalSync = () => useContext(Context);
async function operationId(content: string) {
  const hash = await digestStringAsync(CryptoDigestAlgorithm.SHA256, content);
  return [hash.slice(0,8),hash.slice(8,12),'5'+hash.slice(13,16),'a'+hash.slice(17,20),hash.slice(20,32)].join('-');
}

export function JournalSync({ children }: React.PropsWithChildren) {
  const { journal, personal, mode, acceptSync } = useApp();
  const { session, processing } = useAI();
  const owner = mode === 'personal' && session?.user.id === personal.ai.ownerId ? session?.user.id : undefined;
  const [progress, setProgress] = useState<Progress>({ state: 'inactive' });
  const schedule = useRef<((delay: number, choice?: Decision) => void) | null>(null);
  const retry = useCallback((choice?: Decision) => schedule.current?.(0, choice), []);
  useEffect(() => {
    const client = getSupabaseClient();
    if (!journal || !owner || !client || processing) return;
    let live = true;
    let active = !AppState.currentState || AppState.currentState === 'active';
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: AbortController | undefined;
    let follow = false;
    let failures = 0;
    const plan = (delay: number, choice?: Decision) => {
      clearTimeout(timer);
      if (!active || !live) return;
      if (current) { follow = true; return; }
      timer = setTimeout(() => void run(choice),delay);
    };
    const run = async (choice?: Decision) => {
      if (!live || !active) return;
      const controller = new AbortController();
      current = controller;
      const timeout = setTimeout(() => controller.abort(),30000);
      let delay = 45000;
      if (choice || !failures) setProgress(prev => prev.state === 'saved' && !choice ? prev : {state:'running'});
      try {
        const result = await synchronize(journal,owner,transport(client,owner,controller.signal),operationId,controller.signal,choice);
        if (!live) return;
        failures = 0;
        if (result.updated) acceptSync(result.updated);
        if (result.conflict) {
          setProgress({state:'conflict', conflict:result.conflict});
          delay = -1;
        } else setProgress({state:'saved',savedAt:Date.now()});
      } catch (error) {
        if (!live) return;
        const denied = error instanceof Error && error.message === 'unauthorized';
        setProgress({state:denied ? 'denied' : 'offline'});
        delay = Math.min(60000,2000 * 2 ** Math.min(5,failures++));
      } finally {
        clearTimeout(timeout);
        current = undefined;
        if (live && active && (follow || delay >= 0)) plan(follow ? 400 : delay);
        follow = false;
      }
    };
    schedule.current = plan;
    const listener = AppState.addEventListener('change', value => {
      active = value === 'active';
      if (active) plan(100);
      else clearTimeout(timer);
    });
    const online = () => plan(100);
    if (typeof window !== 'undefined') window.addEventListener?.('online',online);
    plan(100);
    return () => {
      live = false;
      clearTimeout(timer);
      current?.abort();
      listener.remove();
      if (typeof window !== 'undefined') window.removeEventListener?.('online',online);
      schedule.current = null;
    };
  },[journal,owner,processing,acceptSync]);
  useEffect(() => {
    if (owner && !processing) schedule.current?.(550);
  },[personal,owner,processing]);
  const value: Progress = !owner ? {state:'inactive'} : processing || progress.state === 'inactive' ? {state:'pending'} : progress;
  return <Context.Provider value={{...value,retry}}>{children}</Context.Provider>;
}
