import type { NutritionRepository, Snapshot, ThemePreference } from '../domain/models';
import { demoSnapshot, testEntries } from '../domain/demo';

const KEY = 'nutritionai-web-demo-v1';
// Browser preview only. Native iPhone uses openRepository.ts and real SQLite.
export async function openRepository(): Promise<NutritionRepository> {
  const read = (): Snapshot => {
    const saved = localStorage.getItem(KEY);
    return saved ? JSON.parse(saved) : demoSnapshot();
  };
  const write = (snapshot: Snapshot) => localStorage.setItem(KEY, JSON.stringify(snapshot));
  if (!localStorage.getItem(KEY)) write(demoSnapshot());
  return {
    async initialize() {},
    async read() { return read(); },
    async saveTest() {
      const snapshot = read();
      if (snapshot.testSavedAt) return;
      const test = testEntries();
      write({ consumption: [...snapshot.consumption, ...test.consumption], weights: [...snapshot.weights, ...test.weights], testSavedAt: test.testSavedAt });
    },
    async removeTest() {
      const snapshot = read();
      write({ consumption: snapshot.consumption.filter((r) => r.id !== 'test-drink'), weights: snapshot.weights.filter((r) => r.id !== 'test-night'), testSavedAt: null });
    },
    async getTheme() {
      const theme = localStorage.getItem(`${KEY}-theme`);
      return theme === 'light' || theme === 'dark' ? theme : 'system';
    },
    async setTheme(value: ThemePreference) { localStorage.setItem(`${KEY}-theme`, value); },
  };
}
export const storageLabel = 'Veb pregled · lokalno u pregledaču';
