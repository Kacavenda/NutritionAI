import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import type { NutritionRepository, Snapshot, ThemePreference } from '../domain/models';
import { openRepository } from '../storage/openRepository';
import { palettes, type Palette } from '../theme/tokens';
import { openJournal } from '../storage/openJournal';
import { EMPTY_GOALS, type DataMode, type Goals, type JournalEntry, type JournalRepository, type JournalState } from '../domain/journal';
import { DEMO_GOALS } from '../domain/demo';
import { initialAIState } from '../ai/initialContext';
import type { AICommand } from '../ai/models';

type AppContextValue = {
  data: Snapshot; ready: boolean; error: string | null; busy: boolean;
  theme: ThemePreference; dark: boolean; colors: Palette;
  setTheme: (theme: ThemePreference) => Promise<void>;
  runTest: (remove?: boolean) => Promise<void>;
  reload: () => void;
  mode: DataMode; entries: JournalEntry[]; goals: Goals;
  setMode: (mode: DataMode) => Promise<void>;
  saveEntries: JournalRepository['saveMany'];
  saveEntry: (entry: JournalEntry, operationId: string, baseRevision: number) => Promise<void>;
  saveGoals: JournalRepository['setGoals'];
  personal: JournalState;
  journal: JournalRepository | null;
  acceptSync: (state: JournalState) => void;
  applyAI: (command: AICommand) => Promise<void>;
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
  const [journal, setJournal] = useState<JournalRepository | null>(null);
  const [personal, setPersonal] = useState<JournalState>({ entries: [], goals: EMPTY_GOALS, mode: 'demo', ai: initialAIState(), weights: [], symptoms: [] });
  const writing = useRef(false);
  useEffect(() => {
    let active = true;
    Promise.all([openRepository(), openJournal()]).then(async ([repo, personalRepo]) => {
      const snapshot = await repo.read();
      const preference = await repo.getTheme();
      const state = await personalRepo.read();
      if (active) { setRepository(repo); setJournal(personalRepo); setPersonal(state); setData(snapshot); updateTheme(preference); setError(null); }
    }).catch(() => { if (active) setError('Lokalna baza nije dostupna. Pokušaj ponovo.'); });
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && repository) repository.read().then(setData).catch(() => setError('Podaci nisu osveženi. Pokušaj ponovo.'));
      if (state === 'active' && journal && !writing.current) journal.read().then(setPersonal).catch(() => setError('Dnevnik nije osvežen. Pokušaj ponovo.'));
    });
    return () => sub.remove();
  }, [repository, journal]);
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
  const mutate = useCallback(async (action: (repo: JournalRepository) => Promise<void>) => {
    if (!journal) throw new Error('Dnevnik još nije spreman.');
    if (writing.current) throw new Error('Sačekaj da se prethodni unos sačuva.');
    writing.current = true; setBusy(true); setError(null);
    try { await action(journal); setPersonal(await journal.read()); }
    finally { writing.current = false; setBusy(false); }
  }, [journal]);
  const setMode = useCallback((mode: DataMode) => mutate((repo) => repo.setMode(mode)), [mutate]);
  const saveEntry = useCallback((entry: JournalEntry, operationId: string, baseRevision: number) => mutate((repo) => repo.save(entry, operationId, baseRevision)), [mutate]);
  const saveEntries = useCallback<JournalRepository['saveMany']>((changes, plan) => {
    if (personal.mode !== 'personal') throw new Error('Pređi u lični dnevnik za unos obroka.');
    return mutate((repo) => repo.saveMany(changes, plan));
  }, [mutate, personal.mode]);
  const saveGoals = useCallback<JournalRepository['setGoals']>((goals) => mutate((repo) => repo.setGoals(goals)), [mutate]);
  const applyAI = useCallback((command: AICommand) => mutate((repo) => repo.applyAI(command)), [mutate]);
  const acceptSync = useCallback((state: JournalState) => {
    if (!writing.current) setPersonal(state);
  }, []);
  const dark = theme === 'dark' || (theme === 'system' && system === 'dark');
  const shown = personal.mode === 'demo' ? data : { consumption: personal.entries, weights: personal.weights, testSavedAt: null };
  return <Context.Provider value={{ data: shown, ready: !!repository && !!journal, error, busy, theme, dark, colors: palettes[dark ? 'dark' : 'light'], setTheme, runTest,
    mode: personal.mode, entries: personal.entries, goals: personal.mode === 'demo' ? DEMO_GOALS : personal.goals, setMode, saveEntry, saveEntries, saveGoals, personal, applyAI, journal, acceptSync,
    reload: () => { setError(null); setAttempt((v) => v + 1); } }}>{children}</Context.Provider>;
}
export function useApp() {
  const context = useContext(Context);
  if (!context) throw new Error('AppProvider is missing');
  return context;
}
