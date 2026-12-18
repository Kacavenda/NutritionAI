import { applyPlanChange } from '../domain/mealPlan';
import { editGoals, reconcileGoals } from '../domain/goalPlan';
import { canonical, type Checkpoint } from '../sync/records';
import { unchanged, requireOwner } from '../sync/engine';
import type { SqlConnection, SqlDatabase } from './sqliteRepository';
import { checkRevision, EMPTY_GOALS, type DataMode, type Goals, type JournalEntry, type JournalRepository, type JournalState, type Nutrients } from '../domain/journal';
import { SCHEMA_V1 } from '../storage/schema';
import { initialAIState } from '../ai/initialContext';
import { runAICommand } from '../ai/actions';
import type { AIState, LocalWeight, Symptom } from '../ai/models';

// Separate database from the immutable demonstration. No synthetic user entries are seeded.
const SCHEMA = SCHEMA_V1 + `
ALTER TABLE consumption_entries ADD COLUMN quantity REAL NOT NULL DEFAULT 1 CHECK(quantity > 0);
ALTER TABLE consumption_entries ADD COLUMN unit TEXT NOT NULL DEFAULT 'g' CHECK(unit IN ('g','ml','portion'));
ALTER TABLE consumption_entries ADD COLUMN basis TEXT NOT NULL DEFAULT 'portion' CHECK(basis IN ('portion','100'));
ALTER TABLE consumption_entries ADD COLUMN source TEXT NOT NULL DEFAULT 'estimate' CHECK(source IN ('label','estimate','water'));
ALTER TABLE consumption_entries ADD COLUMN input_values_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE consumption_entries ADD COLUMN meal_label TEXT;
ALTER TABLE consumption_entries ADD COLUMN time_precision TEXT NOT NULL DEFAULT 'day';
ALTER TABLE consumption_entries ADD COLUMN created_at TEXT NOT NULL;
ALTER TABLE consumption_entries ADD COLUMN updated_at TEXT NOT NULL;
ALTER TABLE consumption_entries ADD COLUMN local_revision INTEGER NOT NULL CHECK(local_revision > 0);
ALTER TABLE consumption_entries ADD COLUMN server_revision INTEGER;
ALTER TABLE consumption_entries ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
CREATE TABLE sync_outbox (
 operation_id TEXT PRIMARY KEY, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
 operation TEXT NOT NULL CHECK(operation IN ('create','update','soft_delete')),
 base_server_revision INTEGER, payload_json TEXT NOT NULL, before_json TEXT,
 created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','blocked','sent'))
);
CREATE TABLE sync_state (entity_type TEXT PRIMARY KEY, last_pull_watermark TEXT);
PRAGMA user_version = 1;
`;
const SCHEMA_V2 = `
ALTER TABLE consumption_entries ADD COLUMN ai_metadata_json TEXT;
ALTER TABLE weight_entries ADD COLUMN metadata_json TEXT;
CREATE TABLE symptom_entries (id TEXT PRIMARY KEY, payload_json TEXT NOT NULL);
PRAGMA user_version = 2;
`;
type StoredEntry = Omit<JournalEntry, 'input_values' | 'ai_metadata'> & { input_values_json: string; ai_metadata_json: string | null };
const decode = ({ input_values_json, ai_metadata_json, ...row }: StoredEntry): JournalEntry => ({ ...row, input_values: JSON.parse(input_values_json) as Nutrients, ...(ai_metadata_json ? { ai_metadata: JSON.parse(ai_metadata_json) } : {}) });
async function putEntry(tx: SqlConnection, entry: JournalEntry) {
  const { input_values, ai_metadata, ...rest } = entry;
  const record = { ...rest, input_values_json: JSON.stringify(input_values), ai_metadata_json: ai_metadata ? JSON.stringify(ai_metadata) : null };
  const columns = Object.keys(record);
  await tx.runAsync(`INSERT OR REPLACE INTO consumption_entries (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`, ...Object.values(record));
}
export function journalRepository(db: SqlDatabase, createId: () => string = () => globalThis.crypto.randomUUID()): JournalRepository {
  const set = (key: string, value: string) => db.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?, ?)', key, value);
  const read = async (connection: SqlConnection): Promise<JournalState> => {
    const values = await connection.getAllAsync<{ key: string; value: string }>("SELECT * FROM app_settings WHERE key <> 'journal_checkpoint'");
    const settings = Object.fromEntries(values.map((row) => [row.key, row.value]));
    return {
      entries: (await connection.getAllAsync<StoredEntry>('SELECT * FROM consumption_entries')).map(decode),
      ...(settings.meal_plans ? { plans: JSON.parse(settings.meal_plans) } : {}),
      ...(settings.goal_book ? { goalBook: JSON.parse(settings.goal_book) } : {}),
      goals: JSON.parse(settings.goals ?? JSON.stringify(EMPTY_GOALS)) as Goals,
      mode: settings.mode === 'personal' ? 'personal' : 'demo',
      ai: settings.ai_state ? JSON.parse(settings.ai_state) as AIState : initialAIState(),
      weights: (await connection.getAllAsync<{ metadata_json: string }>('SELECT metadata_json FROM weight_entries WHERE metadata_json IS NOT NULL')).map((row) => JSON.parse(row.metadata_json) as LocalWeight),
      symptoms: (await connection.getAllAsync<{ payload_json: string }>('SELECT payload_json FROM symptom_entries')).map((row) => JSON.parse(row.payload_json) as Symptom),
    };
  };
  const checkpoint = async (tx: SqlConnection) => {
    const rows = await tx.getAllAsync<{ value: string }>("SELECT value FROM app_settings WHERE key='journal_checkpoint'");
    return rows.length ? JSON.parse(rows[0].value) as Checkpoint : null;
  };
  const saveMany: JournalRepository['saveMany'] = async (changes, plan) => {
    await db.withExclusiveTransactionAsync(async (tx) => {
      if (plan) {
        const rows = await tx.getAllAsync<{ value: string }>("SELECT value FROM app_settings WHERE key='meal_plans'");
        const next = applyPlanChange(JSON.parse(rows[0]?.value ?? '[]'), plan);
        await tx.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', 'meal_plans', JSON.stringify(next));
      }
      for (const { entry, operationId, baseRevision } of changes) {
        const existingOp = await tx.getAllAsync<{ payload_json: string }>('SELECT payload_json FROM sync_outbox WHERE operation_id = ?', operationId);
        if (existingOp.length) {
          if (existingOp[0].payload_json !== JSON.stringify(entry)) throw new Error('Operacija već postoji sa drugim sadržajem.');
          continue;
        }
        const rows = await tx.getAllAsync<StoredEntry>('SELECT * FROM consumption_entries WHERE id = ?', entry.id);
        const previous = rows[0] ? decode(rows[0]) : undefined;
        checkRevision(previous, entry, baseRevision);
        await putEntry(tx, entry);
        await tx.runAsync('INSERT INTO sync_outbox (operation_id,entity_type,entity_id,operation,base_server_revision,payload_json,before_json,created_at) VALUES (?,?,?,?,?,?,?,?)',
          operationId, 'consumption_entries', entry.id, entry.deleted_at ? 'soft_delete' : previous ? 'update' : 'create', entry.server_revision, JSON.stringify(entry), previous ? JSON.stringify(previous) : null, entry.updated_at);
      }
    });
  };
  return {
    async syncSnapshot() {
      let snapshot!: { state: JournalState; checkpoint: Checkpoint | null };
      await db.withExclusiveTransactionAsync(async tx => { snapshot = { state: await read(tx), checkpoint: await checkpoint(tx) }; });
      return snapshot;
    },
    async commitSync(expected, previous, next, saved, signal, partial) {
      await db.withExclusiveTransactionAsync(async tx => {
        const current = await read(tx);
        requireOwner(current, saved.owner);
        unchanged(expected,current);
        if (signal.aborted || canonical(previous) !== canonical(await checkpoint(tx))) throw new Error('retry');
        const changed = <T extends { id: string }>(old: T[], rows: T[]) => {
          const prior = new Map(old.map(row => [row.id, canonical(row)]));
          return rows.filter(row => prior.get(row.id) !== canonical(row));
        };
        for (const row of changed(current.entries,next.entries)) await putEntry(tx,row);
        for (const row of changed(current.weights,next.weights)) {
          await tx.runAsync('INSERT OR REPLACE INTO weight_entries (id, local_date, measured_at, period, weight_kg, deleted_at, metadata_json) VALUES (?,?,?,?,?,?,?)',
            row.id,row.local_date,row.measured_at,row.period,row.weight_kg,row.deleted_at,JSON.stringify(row));
        }
        for (const row of changed(current.symptoms,next.symptoms)) {
          await tx.runAsync('INSERT OR REPLACE INTO symptom_entries VALUES (?,?)',row.id,JSON.stringify(row));
        }
        for (const [key,value] of [['goals',next.goals],['ai_state',next.ai],['journal_checkpoint',saved]] as const) {
          await tx.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)',key,JSON.stringify(value));
        }
        if (next.goalBook && canonical(next.goalBook) !== canonical(current.goalBook)) {
          await tx.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', 'goal_book', JSON.stringify(next.goalBook));
        }
        if (signal.aborted) throw new Error('cancelled');
        if (!partial) await tx.runAsync("UPDATE sync_outbox SET status='sent' WHERE status='pending'");
      });
    },
    async initialize() {
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      const version = (await db.getAllAsync<{ user_version: number }>('PRAGMA user_version'))[0].user_version;
      if (version > 2) throw new Error('Ažuriraj aplikaciju da otvoriš noviju bazu.');
      if (!version) await db.withExclusiveTransactionAsync((tx) => tx.execAsync(SCHEMA));
      if (version < 2) await db.withExclusiveTransactionAsync((tx) => tx.execAsync(SCHEMA_V2));
    },
    async read() {
      return read(db);
    },
    async save(entry, operationId, baseRevision) {
      await saveMany([{ entry, operationId, baseRevision }]);
    },
    saveMany,
    async setMode(mode: DataMode) { await set('mode', mode); },
    async setGoals(change) {
      await db.withExclusiveTransactionAsync(async tx => {
        const { goals, goalBook } = editGoals(await read(tx), change);
        await tx.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', 'goals', JSON.stringify(goals));
        if (goalBook) await tx.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', 'goal_book', JSON.stringify(goalBook));
      });
    },
    async applyAI(command) {
      await db.withExclusiveTransactionAsync(async (tx) => {
        const before = await read(tx); const after = runAICommand(before, command);
        if (after === before) return;
        const enqueue = async (entity: string, id: string, old: unknown, next: unknown, deleted = false) => {
          await tx.runAsync('INSERT INTO sync_outbox (operation_id,entity_type,entity_id,operation,base_server_revision,payload_json,before_json,created_at) VALUES (?,?,?,?,?,?,?,?)', createId(), entity, id, deleted ? 'soft_delete' : old ? 'update' : 'create', null, JSON.stringify(next), old ? JSON.stringify(old) : null, new Date().toISOString());
        };
        for (const row of after.entries) {
          const old = before.entries.find((item) => item.id === row.id);
          if (JSON.stringify(old) === JSON.stringify(row)) continue;
          await putEntry(tx, row); await enqueue('consumption_entries', row.id, old, row, !!row.deleted_at);
        }
        for (const row of after.weights) {
          const old = before.weights.find((item) => item.id === row.id);
          if (JSON.stringify(old) === JSON.stringify(row)) continue;
          await tx.runAsync('INSERT OR REPLACE INTO weight_entries (id, local_date, measured_at, period, weight_kg, deleted_at, metadata_json) VALUES (?,?,?,?,?,?,?)', row.id, row.local_date, row.measured_at, row.period, row.weight_kg, row.deleted_at, JSON.stringify(row));
          await enqueue('weight_entries', row.id, old, row, !!row.deleted_at);
        }
        for (const row of after.symptoms) {
          const old = before.symptoms.find((item) => item.id === row.id);
          if (JSON.stringify(old) === JSON.stringify(row)) continue;
          await tx.runAsync('INSERT OR REPLACE INTO symptom_entries VALUES (?,?)', row.id, JSON.stringify(row));
          await enqueue('symptom_entries', row.id, old, row, !!row.deleted_at);
        }
        if (JSON.stringify(before.goals) !== JSON.stringify(after.goals)) {
          await tx.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', 'goals', JSON.stringify(after.goals));
          reconcileGoals(before, after);
          if (after.goalBook) await tx.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', 'goal_book', JSON.stringify(after.goalBook));
          await enqueue('goals', 'local-goals', before.goals, after.goals);
        }
        if (JSON.stringify(before.ai.profile) !== JSON.stringify(after.ai.profile)) await enqueue('user_ai_context', 'local-profile', before.ai.profile, after.ai.profile);
        if (JSON.stringify(before.ai.memories) !== JSON.stringify(after.ai.memories)) await enqueue('ai_memory_items', 'local-memories', before.ai.memories, after.ai.memories);
        await tx.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?,?)', 'ai_state', JSON.stringify(after.ai));
      });
    },
  };
}
