import { scheduleFrom } from '../domain/adherence';
import React, { createContext, useContext, useState, useRef } from 'react';
import { readDevice, writeDevice } from '../storage/device';
import { localDate } from '../domain/summary';
import { freshTraining, hasWorkoutData, type Training } from './model';
import { useApp } from '../state/AppProvider';
import { Alert } from 'react-native';
import { sourceFor, syncWorkout } from './live';
type Patch = Partial<Training> | ((current: Training) => Partial<Training> | undefined);
type Store = {
  question: string;
  prepareQuestion: (value: string) => void;
  data: Training;
  pending: Set<string>;
  save: (patch: Patch) => boolean;
};
const TrainingContext = createContext<Store | null>(null);
export function TrainingProvider({ children }: React.PropsWithChildren) {
  const { mode } = useApp();
  // Only a user-initiated handoff to the chat composer. Never persist a draft or put it in a URL.
  const [question, prepareQuestion] = useState('');
  const demo = mode === 'demo';
  const key = 'nutritionai-training-v1-' + (demo ? 'demo' : 'personal');
  const read = () => {
    const empty = freshTraining(demo, localDate());
    try {
      const raw = readDevice(key);
      const data: Training = raw ? { ...empty, ...JSON.parse(raw) } : empty;
      const source = data.active && sourceFor(data, data.active);
      if (source && data.active) data.active = syncWorkout(data.active, source);
      // Very old imported sessions have no stable week/day/row identity. Do not guess it.
      const active = data.active;
      if (active && !active.origin && active.moves.some((m) => m.steps)) {
        const personal = active.moves.filter((m) => !m.steps);
        const logged = active.moves.filter((m) => m.steps && (m.sets.length || m.note.trim()));
        data.active = {
          ...active,
          name: 'Trening',
          active: 0,
          moves: personal,
          unlisted: [
            ...(active.unlisted ?? []),
            ...logged.map((m) => ({ ...m, steps: undefined, target: m.sets.length, reps: '', rpe: null })),
          ],
        };
      }
      // A legacy empty session must not intercept the selected plan's Start button.
      if (data.active && !data.active.moves.length && !hasWorkoutData(data.active)) data.active = undefined;
      const migrate = !demo && !!data.supplements?.length && !data.routineHistory;
      if (migrate) data.routineHistory = scheduleFrom([], data.supplements!, localDate());
      return { data, failed: false, migrationSource: migrate ? raw : undefined };
    } catch {
      return { data: empty, failed: true };
    }
  };
  const stores = useRef<Record<string, ReturnType<typeof read>>>({});
  const [pending] = useState(() => new Set<string>());
  const [, refresh] = useState(0);
  const record = (stores.current[key] ??= read());
  const save = (patch: Patch) => {
    try {
      if (record.failed) throw Error('read');
      const current = stores.current[key].data;
      const update = typeof patch === 'function' ? patch(current) : patch;
      if (!update) return false;
      const next = { ...current, ...update };
      if (next.active && update.blocks && !update.active) {
        const source = sourceFor(next, next.active);
        if (source && source.weeks !== current.blocks.find((b) => b.id === source.id)?.weeks)
          next.active = syncWorkout(next.active, source);
      }
      writeDevice(key, JSON.stringify(next));
      stores.current[key] = { data: next, failed: false };
      refresh((n) => n + 1);
      return true;
    } catch {
      Alert.alert('Izmena nije sačuvana', 'Proveri slobodan prostor i ponovo otvori aplikaciju.');
      return false;
    }
  };
  // Start observing a pre-existing schedule today. Earlier dates are unknown.
  React.useEffect(() => {
    if (!record.migrationSource || stores.current[key] !== record) return;
    try {
      if (readDevice(key) === record.migrationSource) {
        const original = JSON.parse(record.migrationSource);
        writeDevice(key, JSON.stringify({ ...original, routineHistory: record.data.routineHistory }));
      }
    } catch {
      Alert.alert('Istorija rasporeda nije sačuvana', 'Proveri slobodan prostor na telefonu.');
    }
  }, [key, record]);
  return (
    <TrainingContext.Provider
      value={{
        data: record.data,
        save,
        pending,
        question: mode === 'personal' ? question : '',
        prepareQuestion,
      }}
    >
      {children}
    </TrainingContext.Provider>
  );
}
export function useTraining() {
  const store = useContext(TrainingContext);
  if (!store) throw Error('Nedostaje dnevnik treninga');
  return store;
}
