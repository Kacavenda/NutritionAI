import React, { createContext, useContext, useState, useRef } from 'react';
import { readDevice, writeDevice } from '../storage/device';
import { localDate } from '../domain/summary';
import { freshTraining, type Training } from './model';
import { useApp } from '../state/AppProvider';
import { Alert } from 'react-native';
type Store = {
  question: string;
  prepareQuestion: (value: string) => void;
  data: Training;
  save: (patch: Partial<Training>) => boolean;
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
      return { data: raw ? ({ ...empty, ...JSON.parse(raw) } as Training) : empty, failed: false };
    } catch {
      return { data: empty, failed: true };
    }
  };
  const stores = useRef<Record<string, ReturnType<typeof read>>>({});
  const [, refresh] = useState(0);
  const record = (stores.current[key] ??= read());
  const save = (patch: Partial<Training>) => {
    try {
      if (record.failed) throw Error('read');
      const next = { ...stores.current[key].data, ...patch };
      writeDevice(key, JSON.stringify(next));
      stores.current[key] = { data: next, failed: false };
      refresh((n) => n + 1);
      return true;
    } catch {
      Alert.alert('Izmena nije sačuvana', 'Proveri slobodan prostor i ponovo otvori aplikaciju.');
      return false;
    }
  };
  return (
    <TrainingContext.Provider
      value={{ data: record.data, save, question: mode === 'personal' ? question : '', prepareQuestion }}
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
