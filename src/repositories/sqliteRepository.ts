import type { ConsumptionEntry, NutritionRepository, Snapshot, ThemePreference, WeightEntry } from '../domain/models';
import { demoSnapshot, testEntries } from '../domain/demo';
import { SCHEMA_V1, SCHEMA_VERSION } from '../storage/schema';

type Param = string | number | null;
export interface SqlConnection {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: Param[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: Param[]): Promise<T[]>;
}
export interface SqlDatabase extends SqlConnection {
  withExclusiveTransactionAsync(task: (transaction: SqlConnection) => Promise<void>): Promise<void>;
}
async function putSnapshot(db: SqlConnection, snapshot: Snapshot) {
  for (const row of snapshot.weights) {
    await db.runAsync('INSERT OR IGNORE INTO weight_entries VALUES (?, ?, ?, ?, ?, ?)', row.id, row.local_date, row.measured_at, row.period, row.weight_kg, row.deleted_at);
  }
  for (const row of snapshot.consumption) {
    await db.runAsync('INSERT OR IGNORE INTO consumption_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      row.id, row.local_date, row.occurred_at, row.title, row.item_kind, row.energy_kcal, row.protein_g, row.carbs_g, row.fat_g, row.fluid_ml, row.plain_water_ml, row.confirmed_intake, row.deleted_at);
  }
}
export function sqliteRepository(db: SqlDatabase): NutritionRepository {
  const setting = async (key: string) => (await db.getAllAsync<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', key))[0]?.value ?? null;
  return {
    async initialize() {
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      const version = (await db.getAllAsync<{ user_version: number }>('PRAGMA user_version'))[0].user_version;
      if (version > SCHEMA_VERSION) throw new Error('Baza je novija od aplikacije. Ažuriraj aplikaciju.');
      if (version < 1) await db.withExclusiveTransactionAsync(async (tx) => tx.execAsync(SCHEMA_V1));
      await db.withExclusiveTransactionAsync(async (tx) => {
        const seeded = await tx.getAllAsync('SELECT value FROM app_settings WHERE key = ?', 'seeded');
        if (!seeded.length) {
          await putSnapshot(tx, demoSnapshot());
          await tx.runAsync('INSERT INTO app_settings VALUES (?, ?)', 'seeded', '1');
        }
      });
    },
    async read() {
      return {
        consumption: await db.getAllAsync<ConsumptionEntry>('SELECT * FROM consumption_entries'),
        weights: await db.getAllAsync<WeightEntry>('SELECT * FROM weight_entries'),
        testSavedAt: await setting('test_saved_at'),
      };
    },
    async saveTest() {
      await db.withExclusiveTransactionAsync(async (tx) => {
        const existing = await tx.getAllAsync('SELECT value FROM app_settings WHERE key = ?', 'test_saved_at');
        if (existing.length) return;
        const snapshot = testEntries();
        await putSnapshot(tx, snapshot);
        await tx.runAsync('INSERT INTO app_settings VALUES (?, ?)', 'test_saved_at', snapshot.testSavedAt);
      });
    },
    async removeTest() {
      await db.withExclusiveTransactionAsync(async (tx) => {
        await tx.runAsync('DELETE FROM consumption_entries WHERE id = ?', 'test-drink');
        await tx.runAsync('DELETE FROM weight_entries WHERE id = ?', 'test-night');
        await tx.runAsync('DELETE FROM app_settings WHERE key = ?', 'test_saved_at');
      });
    },
    async getTheme() {
      const value = await setting('theme');
      return value === 'light' || value === 'dark' ? value : 'system';
    },
    async setTheme(value: ThemePreference) {
      await db.runAsync('INSERT OR REPLACE INTO app_settings VALUES (?, ?)', 'theme', value);
    },
  };
}
