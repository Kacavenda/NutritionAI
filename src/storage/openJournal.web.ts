import { canonical, type Checkpoint } from '../sync/records';
import { unchanged, requireOwner } from '../sync/engine';
import { checkRevision, EMPTY_GOALS, validateGoals, type JournalEntry, type JournalRepository, type JournalState } from '../domain/journal';
import { initialAIState } from '../ai/initialContext';
import { runAICommand } from '../ai/actions';
const KEY = 'nutritionai-web-personal-v1';
type Stored = JournalState & { checkpoint?: Checkpoint; operations: { id: string; entry: JournalEntry; before: JournalEntry | null }[] };
// Preview only: a single localStorage commit keeps each mutation and its history together.
export async function openJournal(): Promise<JournalRepository> {
  const read = (): Stored => ({ ai: initialAIState(), weights: [], symptoms: [], ...JSON.parse(localStorage.getItem(KEY) ?? JSON.stringify({ entries: [], goals: EMPTY_GOALS, mode: 'demo', operations: [] })) });
  const write = (state: Stored) => localStorage.setItem(KEY, JSON.stringify(state));
  function journal({ ai, weights, symptoms, entries, goals, mode }: Stored): JournalState {
    return { ai, weights, symptoms, entries, goals, mode };
  }
  return {
    async initialize() {}, async read() { return journal(read()); },
    async syncSnapshot() {
      const value = read();
      return { state: journal(value), checkpoint: value.checkpoint ?? null };
    },
    async commitSync(expected, previous, next, saved, signal) {
      const current = read();
      requireOwner(current,saved.owner);
      unchanged(expected,journal(current));
      if (signal.aborted || canonical(previous) !== canonical(current.checkpoint ?? null)) throw new Error('retry');
      write({ ...current, ...next, checkpoint:saved });
    },
    async save(entry, operationId, baseRevision) {
      const state = read(); const op = state.operations.find((row) => row.id === operationId);
      if (op) {
        if (JSON.stringify(op.entry) !== JSON.stringify(entry)) throw new Error('Operacija već postoji sa drugim sadržajem.');
        return;
      }
      const previous = state.entries.find((row) => row.id === entry.id);
      checkRevision(previous, entry, baseRevision);
      write({ ...state, entries: [...state.entries.filter((row) => row.id !== entry.id), entry], operations: [...state.operations, { id: operationId, entry, before: previous ?? null }] });
    },
    async setMode(mode) { write({ ...read(), mode }); },
    async setGoals(goals) { validateGoals(goals); write({ ...read(), goals }); },
    async applyAI(command) {
      const before = read();
      const previous = journal(before);
      const after = runAICommand(previous, command);
      if (after !== previous) write({ ...before, ...after });
    },
  };
}
