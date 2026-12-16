import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sqliteRepository, type SqlDatabase } from '../src/repositories/sqliteRepository';
import { dailySummary, localDate, morningSummary } from '../src/domain/summary';

function adapter(db: DatabaseSync): SqlDatabase {
  const connection: SqlDatabase = {
    async execAsync(sql) { db.exec(sql); },
    async runAsync(sql, ...params) { return db.prepare(sql).run(...params); },
    async getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]> { return db.prepare(sql).all(...params) as T[]; },
    async withExclusiveTransactionAsync(task) {
      db.exec('BEGIN IMMEDIATE');
      try { await task(connection); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  return connection;
}
test('real SQLite: migrations, idempotent writes, close/reopen, theme persistence and scoped test removal', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nutritionai-test-'));
  const path = join(dir, 'demo.db');
  let db = new DatabaseSync(path);
  try {
    let repo = sqliteRepository(adapter(db));
    await repo.initialize(); await repo.initialize();
    const before = await repo.read();
    assert.equal(before.consumption.length, 3);
    await repo.saveTest(); await repo.saveTest(); await repo.setTheme('dark');
    db.close(); db = new DatabaseSync(path);
    repo = sqliteRepository(adapter(db)); await repo.initialize();
    const after = await repo.read();
    assert.equal(after.consumption.length, 4);
    assert.equal(after.weights.length, 8);
    assert.ok(after.testSavedAt);
    assert.equal(await repo.getTheme(), 'dark');
    const day = localDate();
    assert.equal(dailySummary(after.consumption, day).energy.known - dailySummary(before.consumption, day).energy.known, 120);
    assert.equal(dailySummary(after.consumption, day).fluidMl - dailySummary(before.consumption, day).fluidMl, 250);
    assert.deepEqual(morningSummary(after.weights, day), morningSummary(before.weights, day));
    await repo.removeTest();
    assert.deepEqual(await repo.read(), before);
    assert.equal(await repo.getTheme(), 'dark');
    assert.throws(() => db.prepare("UPDATE weight_entries SET period = 'afternoon'").run());
    assert.throws(() => db.prepare('UPDATE consumption_entries SET plain_water_ml = fluid_ml + 1').run());
    assert.throws(() => db.prepare('UPDATE consumption_entries SET energy_kcal = -1').run());
  } finally { db.close(); rmSync(dir, { recursive: true }); }
});
test('test write is atomic when a statement fails', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const repo = sqliteRepository(adapter(db)); await repo.initialize();
    const before = await repo.read();
    db.exec("CREATE TRIGGER fail_test BEFORE INSERT ON consumption_entries WHEN NEW.id = 'test-drink' BEGIN SELECT RAISE(ABORT, 'injected failure'); END;");
    await assert.rejects(() => repo.saveTest());
    assert.deepEqual(await repo.read(), before);
  } finally { db.close(); }
});
