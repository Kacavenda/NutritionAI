import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import type { NutritionRepository, Snapshot, ThemePreference } from '../domain/models';
import { openRepository } from '../storage/openRepository';
import { palettes, type Palette } from '../theme/tokens';
type AppContextValue = {
  data: Snapshot; ready: boolean; error: string | null; busy: boolean;
  theme: ThemePreference; dark: boolean; colors: Palette;
  setTheme: (theme: ThemePreference) => Promise<void>;
  runTest: (remove?: boolean) => Promise<void>;
  reload: () => void;
};
const Context = createContext<AppContextValue | null>(null);
export function AppProvider({ children }: React.PropsWithChildren) {
  const system = useColorScheme();
  const [repository, setRepository] = useState<NutritionRepository | null>(null);
  const [data, setData] = useState<Snapshot>({ consumption: [], weights: [], testSavedAt: null });
  const [theme, updateTheme] = useState<ThemePreference>('system');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    openRepository().then(async (repo) => {
      const snapshot = await repo.read();
      const preference = await repo.getTheme();
      if (active) { setRepository(repo); setData(snapshot); updateTheme(preference); setError(null); }
    }).catch(() => { if (active) setError('Lokalna baza nije dostupna. Pokušaj ponovo.'); });
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && repository) repository.read().then(setData).catch(() => setError('Podaci nisu osveženi. Pokušaj ponovo.'));
    });
    return () => sub.remove();
  }, [repository]);
  const setTheme = useCallback(async (next: ThemePreference) => {
    if (!repository) return;
    try { await repository.setTheme(next); updateTheme(next); setError(null); }
    catch { setError('Tema nije sačuvana. Pokušaj ponovo.'); }
  }, [repository]);
  const runTest = useCallback(async (remove = false) => {
    if (!repository || busy) return;
    setBusy(true); setError(null);
    try {
      if (remove) await repository.removeTest(); else await repository.saveTest();
      setData(await repository.read());
    } catch { setError('Test nije sačuvan. Pokušaj ponovo.'); }
    finally { setBusy(false); }
  }, [repository, busy]);
  const dark = theme === 'dark' || (theme === 'system' && system === 'dark');
  return <Context.Provider value={{ data, ready: !!repository, error, busy, theme, dark, colors: palettes[dark ? 'dark' : 'light'], setTheme, runTest,
    reload: () => { setError(null); setAttempt((v) => v + 1); } }}>{children}</Context.Provider>;
}
export function useApp() {
  const context = useContext(Context);
  if (!context) throw new Error('AppProvider is missing');
  return context;
}
