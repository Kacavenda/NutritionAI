import { confirmPlan, undoPlan, type MealPlan } from '../src/domain/mealPlan';
import { goalRevision, resolveDay } from '../src/domain/goalPlan';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildEntry, draftFor, EMPTY_GOALS, validDay, type EntryDraft } from '../src/domain/journal';
import { dailySummary, localDate } from '../src/domain/summary';
import { journalRepository } from '../src/repositories/journalRepository';
import type { SqlDatabase } from '../src/repositories/sqliteRepository';
import { initialAIState } from '../src/ai/initialContext';

function adapter(db: DatabaseSync): SqlDatabase {
  const api: SqlDatabase = {
    async execAsync(sql) { db.exec(sql); },
    async runAsync(sql, ...params) { return db.prepare(sql).run(...params); },
    async getAllAsync<T>(sql: string, ...params: (string | number | null)[]) { return db.prepare(sql).all(...params) as T[]; },
    async withExclusiveTransactionAsync(task) {
      db.exec('BEGIN IMMEDIATE');
      try { await task(api); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  return api;
}
const drink = (): EntryDraft => ({ ...draftFor(undefined, localDate(), 'beverage'), title: 'Test napitak', quantity: '250', basis: '100', source: 'label', energy: '48', protein: '3,2', carbs: '4.8' });

test('per-100 portions, decimal commas, unknowns, water and exact intake totals', () => {
  const row = buildEntry(drink(), randomUUID());
  assert.equal(row.energy_kcal, 120); assert.equal(row.protein_g, 8); assert.equal(row.carbs_g, 12); assert.equal(row.fat_g, null);
  assert.equal(row.fluid_ml, 250); assert.equal(row.plain_water_ml, 0);
  assert.equal(localDate(new Date(row.occurred_at)), row.local_date);
  const sum = dailySummary([row, row], row.local_date);
  assert.equal(sum.energy.known, 120); assert.equal(sum.fluidMl, 250); assert.equal(sum.fat.missing, 1);
  const portion = buildEntry({ ...drink(), basis: 'portion', energy: '120' }, randomUUID());
  assert.equal(portion.energy_kcal, 120);
  const water = buildEntry({ ...drink(), source: 'water' }, randomUUID());
  assert.equal(water.energy_kcal, 0); assert.equal(water.plain_water_ml, 250);
  const edited = buildEntry({ ...draftFor(row), quantity: '500' }, row.id, new Date(), row);
  assert.equal(edited.energy_kcal, 240); assert.equal(edited.local_revision, 2);
  assert.equal(edited.input_values.energy_kcal, 48); assert.equal(edited.created_at, row.created_at);
});

test('reject malformed, negative, impossible dates and overflow; preserve date across DST', () => {
  for (const quantity of ['0', '-1', 'NaN', '1e5', '1,2,3', 'Infinity']) assert.throws(() => buildEntry({ ...drink(), quantity }, randomUUID()));
  for (const date of ['2026-02-30', '2026-13-01', '2099-01-01']) assert.throws(() => buildEntry({ ...drink(), date }, randomUUID()));
  assert.throws(() => buildEntry({ ...drink(), energy: '-1' }, randomUUID()));
  assert.throws(() => buildEntry({ ...drink(), energy: '1000000', quantity: '1000' }, randomUUID()));
  assert.throws(() => buildEntry({ ...drink(), title: ' ' }, randomUUID()));
  for (const date of ['2026-03-28', '2026-03-29', '2025-10-26']) {
    const entry = buildEntry({ ...drink(), date }, randomUUID());
    assert.equal(localDate(new Date(entry.occurred_at)), date);
    assert.equal(entry.time_precision, 'day');
  }
  assert.equal(validDay('2026-10-15', new Date('2026-10-14T22:30:00Z')), true);
});

test('personal SQLite: no seeds, CRUD, idempotency, revisions, mode/goals and close/reopen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nutritionai-personal-'));
  const path = join(dir, 'personal.db'); let db = new DatabaseSync(path);
  try {
    let repo = journalRepository(adapter(db)); await repo.initialize(); await repo.initialize();
    assert.deepEqual(await repo.read(), { entries: [], goals: EMPTY_GOALS, mode: 'demo', ai: initialAIState(), weights: [], symptoms: [] });
    const row = buildEntry(drink(), randomUUID()); const op = randomUUID();
    await repo.save(row, op, 0); await repo.save(row, op, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sync_outbox').get()?.n, 1);
    await assert.rejects(() => repo.save({ ...row, title: 'Other' }, op, 0));
    const edited = buildEntry({ ...draftFor(row), quantity: '500' }, row.id, new Date(), row);
    await repo.save(edited, randomUUID(), 1);
    await assert.rejects(() => repo.save(edited, randomUUID(), 1));
    await repo.setMode('personal'); await repo.setGoals({ ...EMPTY_GOALS, energy: 2600, fluids: 2800 });
    db.close(); db = new DatabaseSync(path); repo = journalRepository(adapter(db)); await repo.initialize();
    const saved = await repo.read(); assert.equal(saved.mode, 'personal'); assert.equal(saved.goals.energy, 2600);
    assert.equal(saved.entries[0].fat_g, null); assert.equal(saved.entries[0].energy_kcal, 240);
    const deleted = { ...edited, deleted_at: new Date().toISOString(), local_revision: 3 };
    await repo.save(deleted, randomUUID(), 2);
    assert.equal(dailySummary((await repo.read()).entries, row.local_date).count, 0);
    const history = db.prepare('SELECT before_json, operation FROM sync_outbox ORDER BY rowid').all();
    assert.deepEqual(history.map((item) => item.operation), ['create', 'update', 'soft_delete']);
    assert.equal(JSON.parse(history[1].before_json as string).quantity, 250);
    await assert.rejects(() => repo.save({ ...edited, local_revision: 4 }, randomUUID(), 3));
    await repo.setMode('demo'); assert.equal((await repo.read()).entries.length, 1);
    await assert.rejects(() => repo.setGoals({ ...EMPTY_GOALS, energy: 0 }));
    assert.equal((await repo.read()).goals.energy, 2600);
  } finally { db.close(); rmSync(dir, { recursive: true }); }
});

test('personal SQLite rolls back both entry and queue when outbox write fails', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const repo = journalRepository(adapter(db)); await repo.initialize();
    db.exec("CREATE TRIGGER fail_queue BEFORE INSERT ON sync_outbox BEGIN SELECT RAISE(ABORT, 'injected failure'); END;");
    await assert.rejects(() => repo.save(buildEntry(drink(), randomUUID()), randomUUID(), 0));
    assert.equal((await repo.read()).entries.length, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sync_outbox').get()?.n, 0);
  } finally { db.close(); }
});

test('manual morning and evening measurements persist separately and retry idempotently in SQLite',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const repo=journalRepository(adapter(db));await repo.initialize();
  const now='2026-10-13T22:20:00.000Z', date=localDate(new Date(now));
  const command={type:'measurement',id:randomUUID(),now,date,period:'morning',kg:80.1} as const;
  await assert.rejects(repo.applyAI(command));
  await repo.setMode('personal');
  await repo.applyAI(command);await repo.applyAI(command);
  await repo.applyAI({...command,id:randomUUID(),period:'night',kg:81});
  await assert.rejects(repo.applyAI({...command,id:randomUUID(),kg:-1}));
  const rows=(await repo.read()).weights;
  assert.equal(rows.length,2);
  assert.equal(rows.find(w=>w.period==='morning')?.measured_at,now);
  assert.ok(rows.every(w=>w.local_date===date&&w.dirty===1));
  assert.equal(rows.find(w=>w.period==='night')?.weight_kg,81);
 }finally{db.close()}
});

test('multi-item meal rolls back all entries and outbox changes, retry is idempotent', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const repo = journalRepository(adapter(db));
    await repo.initialize();
    const change = () => ({ entry: buildEntry(drink(), randomUUID()), operationId: randomUUID(), baseRevision: 0 });
    const rows = [change(), change()];
    await assert.rejects(repo.saveMany([rows[0], { ...rows[1], baseRevision: 1 }]));
    assert.equal((await repo.read()).entries.length, 0);
    assert.equal(db.prepare('SELECT * FROM sync_outbox').all().length, 0);
    await repo.saveMany(rows);
    await repo.saveMany(rows);
    assert.equal((await repo.read()).entries.length, 2);
    assert.equal(db.prepare('SELECT * FROM sync_outbox').all().length, 2);
  } finally { db.close(); }
});

test('SQLite keeps both targets and the day override atomically without changing the journal', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const repo = journalRepository(adapter(db));
    await repo.initialize();
    await repo.setMode('personal');
    const g = { ...EMPTY_GOALS, energy: 2400, fluids: 3100 };
    await repo.setGoals({ expected: goalRevision(await repo.read()), plan: {
      base: g, split: true, days: [0, 2], train: { ...g, energy: 3000 }, rest: g,
    } });
    const current = await repo.read();
    const edit = { expected: goalRevision(current), choice: 'rest' as const, day: localDate() };
    await repo.setGoals(edit);
    await assert.rejects(() => repo.setGoals(edit));
    const saved = await journalRepository(adapter(db)).read();
    assert.equal(resolveDay(saved, localDate(), true).goals.energy, 2400);
    assert.equal(saved.goalBook?.versions.at(-1)?.train.energy, 3000);
    assert.equal(saved.goals.fluids, 3100);
    assert.deepEqual(saved.entries, []);
  } finally { db.close(); }
});

test('meal plans commit with confirmed entries and undo, roll back failures and reject stale taps', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const repo = journalRepository(adapter(db));
    await repo.initialize();
    await repo.setMode('personal');
    const after: MealPlan = { id:randomUUID(), day:localDate(), name:'Napitak', label:'Doručak',
      quantity:125, basis:250, unit:'ml', items:[drink()] };
    await repo.saveMany([], { after });
    assert.equal((await repo.read()).entries.length, 0);
    const { changes, plan } = confirmPlan(after,randomUUID);
    await assert.rejects(repo.saveMany([...changes, { ...changes[0], operationId:randomUUID() }],plan));
    assert.equal((await repo.read()).plans?.[0].logged, undefined);
    assert.equal((await repo.read()).entries.length, 0);
    await repo.saveMany(changes,plan);
    const stale = confirmPlan(after,randomUUID);
    await assert.rejects(repo.saveMany(stale.changes,stale.plan));
    const saved = await repo.read();
    assert.equal(dailySummary(saved.entries,localDate()).fluidMl,125);
    assert.throws(()=>undoPlan(saved.plans![0], [{...saved.entries[0],local_revision:2}],randomUUID));
    const undo = undoPlan(saved.plans![0],saved.entries,randomUUID);
    await repo.saveMany(undo.changes,undo.plan);
    assert.equal((await repo.read()).plans?.[0].logged, undefined);
    assert.equal(dailySummary((await repo.read()).entries,localDate()).count,0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sync_outbox').get()?.n,2);
  } finally { db.close(); }
});
