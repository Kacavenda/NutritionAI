import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { runAICommand } from '../src/ai/actions';
import { initialAIState } from '../src/ai/initialContext';
import { EMPTY_GOALS, buildEntry, draftFor, type JournalState } from '../src/domain/journal';
import { dailySummary, morningSummary } from '../src/domain/summary';
import { buildRequest, buildAIContext } from '../src/ai/context/buildAIContext';
import { journalRepository } from '../src/repositories/journalRepository';
import type { SqlDatabase } from '../src/repositories/sqliteRepository';
import type { Action, AIResponse, FoodPayload, Reply } from '../supabase/functions/_shared/contracts';

const now = '2026-10-15T10:00:00.000Z', day = '2026-10-15';
const fresh = (): JournalState => ({ mode: 'personal', entries: [], goals: { ...EMPTY_GOALS }, weights: [], symptoms: [], ai: initialAIState() });
const reply = (actions: Action[] = [], extra: Partial<Reply> = {}): Reply => ({ message: 'Obrađeno.', recommendation: '', recommendation_basis: 'current_context', actions, clarification: null, proactiveInsight: null, research: null, ...extra });
const food = (overrides: Partial<FoodPayload> = {}): FoodPayload => ({ title: 'Belo meso', date: day, quantity: 200, unit: 'g', meal: null, plain_water: false, nutrients: { energy_kcal: 220, protein_g: 46, carbs_g: 0, fat_g: 3, potassium_mg: 100, sodium_mg: null, magnesium_mg: null }, source_type: 'ai_estimate', source_id: null, source_url: null, confidence: 0.6, quantity_source: 'explicit', evidence: 'Pojeo sam 200g belog mesa.', preparation: 'unknown', ...overrides });
function start(state: JournalState, text: string) { const id = randomUUID(); return { id, state: runAICommand(state, { type: 'start_turn', id, text, now }) }; }
function answer(state: JournalState, id: string, result: Reply) { return runAICommand(state, { type: 'receive', id, response: { requestId: id, reply: result, sources: [], webUsed: false }, ids: result.actions.map(() => randomUUID()), now }); }
function turn(state: JournalState, text: string, result: Reply) { const next = start(state, text); return answer(next.state, next.id, result); }
function resolve(state: JournalState, decision: 'confirm' | 'reject' | 'undo', index = state.ai.turns.length - 1, receipt = 0) { const t = state.ai.turns[index]; return runAICommand(state, { type: 'resolve', turnId: t.id, actionId: t.receipts[receipt].id, decision, now }); }

test('A: factual food auto-applies once; provenance, atomic rejection and real Undo', () => {
  let state = turn(fresh(), food().evidence, reply([{ type: 'add_food', payload: food() }]));
  assert.equal(dailySummary(state.entries, day).energy.known, 220);
  assert.equal(state.entries[0].ai_metadata?.is_estimated, true);
  assert.equal(state.entries[0].ai_metadata?.potassium_mg, null);
  const t = state.ai.turns[0];
  assert.deepEqual(answer(state, t.id, t.response!.reply), state);
  state = resolve(state, 'undo'); assert.equal(dailySummary(state.entries, day).count, 0);
  assert.equal(state.entries[0].local_revision, 2); assert.equal(state.ai.turns[0].receipts[0].status, 'undone');
  assert.deepEqual(resolve(state, 'undo'), state);
  const pending = start(fresh(), food().evidence);
  assert.throws(() => answer(pending.state, pending.id, reply([{ type: 'add_food', payload: food({ quantity: 250 }) }])));
  assert.equal(pending.state.entries.length, 0);
});

test('B/C: missing quantity cannot write; only clarification followed by unknown allows estimate', () => {
  const estimated = food({ title: 'Pirinač', quantity: 150, evidence: 'Pojeo sam pirinač.', quantity_source: 'estimated_after_unknown' });
  assert.throws(() => turn(fresh(), estimated.evidence, reply([{ type: 'add_food', payload: estimated }])));
  let state = turn(fresh(), estimated.evidence, reply([], { clarification: { kind: 'quantity', question: 'Koliko grama?' } }));
  assert.equal(state.entries.length, 0);
  state = turn(state, 'Ne znam koliko je bilo, standardna porcija.', reply([{ type: 'add_food', payload: estimated }]));
  assert.equal(state.entries[0].quantity, 150); assert.equal(state.entries[0].ai_metadata?.is_estimated, true);
  assert.throws(() => turn(fresh(), food().evidence, reply([{ type: 'add_food', payload: food() }], { clarification: { kind: 'preparation', question: 'Sirovo?' } })));
});

test('D/E: water and caloric drinks are single logical records across fluid and nutrition totals', () => {
  let state = turn(fresh(), 'Popio sam 500ml vode.', reply([{ type: 'add_beverage', payload: food({ title: 'Voda', quantity: 500, unit: 'ml', plain_water: true, evidence: 'Popio sam 500ml vode.' }) }]));
  assert.equal(dailySummary(state.entries, day).energy.known, 0);
  state = turn(state, 'Popio sam 500ml mleka.', reply([{ type: 'add_beverage', payload: food({ title: 'Mleko', quantity: 500, unit: 'ml', evidence: 'Popio sam 500ml mleka.' }) }]));
  const sum = dailySummary(state.entries, day);
  assert.equal(sum.fluidMl, 1000); assert.equal(sum.waterMl, 500); assert.equal(sum.energy.known, 220); assert.equal(sum.count, 2);
  assert.equal(dailySummary(resolve(state, 'undo').entries, day).fluidMl, 500);
});

test('F/G/H: explicit morning only, evening reference, original symptoms and no seeded measurements', () => {
  let state = fresh(); assert.equal(morningSummary(state.weights, day).latest, null);
  state = turn(state, 'Jutros sam imao 92.4kg.', reply([{ type: 'add_weight', payload: { date: day, weight_kg: 92.4, period: 'morning', evidence: 'Jutros sam imao 92.4kg.' } }]));
  const official = morningSummary(state.weights, day);
  state = turn(state, 'Pred spavanje 94.1kg.', reply([{ type: 'add_weight', payload: { date: day, weight_kg: 94.1, period: 'night', evidence: 'Pred spavanje 94.1kg.' } }]));
  assert.deepEqual(morningSummary(state.weights, day), official);
  assert.throws(() => turn(state, '94.1kg', reply([{ type: 'add_weight', payload: { date: day, weight_kg: 94.1, period: 'morning', evidence: '94.1kg' } }])));
  state = turn(state, 'Danas sam baš bloated.', reply([{ type: 'add_symptom', payload: { date: day, category: 'bloating', original_text: 'Danas sam baš bloated.' } }]));
  assert.equal(state.symptoms[0].original_text, 'Danas sam baš bloated.'); assert.equal(state.ai.memories.length, 0);
});

test('I: delete confirmation and Undo; conflicting manual edits are never overwritten', () => {
  let state = turn(fresh(), food().evidence, reply([{ type: 'add_food', payload: food() }]));
  state = turn(state, 'Obriši ono belo meso.', reply([{ type: 'propose_delete', payload: { entity: 'consumption', target_id: state.entries[0].id, expected_revision: 1 } }]));
  assert.equal(state.entries[0].deleted_at, null); assert.equal(state.ai.turns[1].receipts[0].status, 'pending');
  state = resolve(state, 'confirm'); assert.ok(state.entries[0].deleted_at);
  state = resolve(state, 'undo'); assert.equal(state.entries[0].deleted_at, null);
  assert.equal(state.entries[0].local_revision, 3);
  assert.throws(() => resolve(state, 'undo', 0), /naknadno/);
  const base = state.entries[0]; state.entries[0] = buildEntry({ ...draftFor(base), title: 'Ručno izmenjeno' }, base.id, new Date(now), base);
  assert.throws(() => resolve(state, 'undo', 0));
});

test('bulk adds, goals, target weight, patterns and labels all require review; verified values override model', () => {
  let state = turn(fresh(), food().evidence, reply([{ type: 'add_food', payload: food() }, { type: 'add_food', payload: food() }]));
  assert.equal(state.entries.length, 0); state = resolve(state, 'confirm', 0, 0); assert.equal(state.entries.length, 1);
  state = resolve(state, 'reject', 0, 1); assert.equal(state.entries.length, 1);
  const label: Action = { type: 'propose_label', payload: { id: 'chicken', title: 'Belo meso', unit: 'g', per_100: { ...food().nutrients, energy_kcal: 100, potassium_mg: 20 }, evidence: 'Deklaracija: 100 kcal i kalijum 20 mg na 100 g.' } };
  state = turn(state, label.payload.evidence, reply([label])); assert.equal(state.ai.profile.verified_labels.length, 0);
  state = resolve(state, 'confirm');
  state = turn(state, food().evidence, reply([{ type: 'add_food', payload: food({ source_type: 'verified_saved_label', source_id: 'chicken' }) }]));
  assert.equal(state.entries[1].energy_kcal, 200); assert.equal(state.entries[1].ai_metadata?.potassium_mg, 40); assert.equal(state.entries[1].ai_metadata?.is_estimated, false);
  for (const action of [{ type: 'propose_goals', payload: { ...EMPTY_GOALS, energy: 2800 } }, { type: 'propose_profile', payload: { target_weight_kg: 91, target_date: null, preference: null } }, { type: 'propose_memory', payload: { text: 'Mogući obrazac koji pratimo.', evidence: 'Lična beleška.' } }] as Action[]) {
    const prior = state; state = turn(state, 'Predloži promenu.', reply([action])); assert.equal(state.ai.turns.at(-1)!.receipts[0].status, 'pending');
    assert.deepEqual(state.goals, prior.goals); assert.deepEqual(state.ai.profile, prior.ai.profile); assert.deepEqual(state.ai.memories, prior.ai.memories);
    state = resolve(state, 'confirm'); state = resolve(state, 'undo');
  }
});

test('J: compact context contains unsynced history, goals, symptoms, aliases; bounded turns and no invented labels', () => {
  let state = turn(fresh(), food().evidence, reply([{ type: 'add_food', payload: food() }]));
  state = turn(state, 'Danas sam baš bloated.', reply([{ type: 'add_symptom', payload: { date: day, category: 'bloating', original_text: 'Danas sam baš bloated.' } }]));
  for (let i = 0; i < 20; i++) state = turn(state, `Pitanje ${i}`, reply());
  state.ai.profile.aliases.push({ id: 'test', name: 'test obrok', ingredients: [{ title: 'Primer', quantity: 1, unit: 'portion' }] });
  const req = buildRequest(state, randomUUID(), 'Šta da jedem sada?', new Date(now));
  assert.equal(req.history.length, 16); assert.equal(JSON.stringify(req.context).includes('Belo meso'), true); assert.equal(JSON.stringify(req.context).includes('bloated'), true);
  assert.equal(JSON.stringify(req.context).includes('test obrok'), true); assert.equal(state.ai.profile.supplement.potassium_mg, null);
  assert.equal((buildAIContext(state, 'Šta da jedem sada?', new Date(now)).consumption as unknown[]).length, 1);
});

test('malformed response, cross-request response, duplicate IDs and account switching fail closed', () => {
  const next = start(fresh(), food().evidence);
  const response: AIResponse = { requestId: next.id, reply: reply([{ type: 'add_food', payload: food() }]), sources: [], webUsed: false };
  assert.throws(() => runAICommand(next.state, { type: 'receive', id: next.id, response: { ...response, requestId: randomUUID() }, ids: [randomUUID()], now }));
  assert.throws(() => runAICommand(next.state, { type: 'receive', id: next.id, response, ids: ['not-an-id'], now }));
  assert.throws(() => answer(next.state, next.id, reply([{ type: 'add_food', payload: { ...food(), quantity: -2 } }])));
  const bound = runAICommand(fresh(), { type: 'bind_owner', id: randomUUID() });
  assert.throws(() => runAICommand(bound, { type: 'bind_owner', id: randomUUID() }));
  assert.throws(() => answer({ ...next.state, mode: 'demo' }, next.id, response.reply));
});

test('insights deduplicate and preserve dismissal without repeat bubbles', () => {
  const response = reply([], { proactiveInsight: { priority: 'high', text: 'Još nema unosa danas.', evidence_ids: [] } });
  let state = turn(fresh(), 'Kako stojim?', response);
  state = runAICommand(state, { type: 'insight', id: state.ai.insights[0].id, status: 'dismissed', bubbleShown: true });
  state = turn(state, 'Kako stojim?', response);
  assert.equal(state.ai.insights.length, 1); assert.equal(state.ai.insights[0].status, 'dismissed'); assert.equal(state.ai.insights[0].bubbleShown, true);
});

function adapter(db: DatabaseSync): SqlDatabase {
  const api: SqlDatabase = { async execAsync(sql) { db.exec(sql); }, async runAsync(sql, ...args) { return db.prepare(sql).run(...args); }, async getAllAsync<T>(sql: string, ...args: (string | number | null)[]) { return db.prepare(sql).all(...args) as T[]; }, async withExclusiveTransactionAsync(fn) { db.exec('BEGIN IMMEDIATE'); try { await fn(api); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } } }; return api;
}
test('real SQLite: AI receipt/entry/outbox commit and rollback together; retries survive repository recreation', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    let repo = journalRepository(adapter(db)); await repo.initialize(); await repo.setMode('personal');
    const id = randomUUID(), ids = [randomUUID()]; await repo.applyAI({ type: 'start_turn', id, text: food().evidence, now });
    const command = { type: 'receive' as const, id, ids, now, response: { requestId: id, reply: reply([{ type: 'add_food', payload: food() }]), sources: [], webUsed: false } };
    db.exec("CREATE TRIGGER fail_ai_queue BEFORE INSERT ON sync_outbox BEGIN SELECT RAISE(ABORT, 'injected'); END;");
    await assert.rejects(() => repo.applyAI(command)); assert.equal((await repo.read()).entries.length, 0); assert.equal((await repo.read()).ai.turns[0].status, 'sending');
    db.exec('DROP TRIGGER fail_ai_queue'); await repo.applyAI(command);
    repo = journalRepository(adapter(db)); await repo.initialize(); await repo.applyAI(command);
    assert.equal((await repo.read()).entries.length, 1); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sync_outbox').get()!.n, 1);
    await repo.applyAI({ type: 'resolve', turnId: id, actionId: ids[0], decision: 'undo', now });
    assert.equal(dailySummary((await repo.read()).entries, day).count, 0); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sync_outbox').get()!.n, 2);
    assert.equal(db.prepare('PRAGMA user_version').get()!.user_version, 2);
  } finally { db.close(); }
});

test('existing v1 personal journal migrates to v2 without changing entries, goals or outbox', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    const repo = journalRepository(adapter(db)); await repo.initialize(); await repo.setMode('personal');
    const row = buildEntry({ ...draftFor(undefined, day), title: 'Existing meal', quantity: '100', energy: '250' }, randomUUID(), new Date(now));
    await repo.save(row, randomUUID(), 0); await repo.setGoals({ ...EMPTY_GOALS, energy: 2800 });
    db.exec('ALTER TABLE consumption_entries DROP COLUMN ai_metadata_json; ALTER TABLE weight_entries DROP COLUMN metadata_json; DROP TABLE symptom_entries; PRAGMA user_version = 1;');
    await repo.initialize(); const state = await repo.read(); assert.deepEqual(state.entries, [row]); assert.equal(state.goals.energy, 2800); assert.equal(state.mode, 'personal'); assert.equal(state.ai.turns.length, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sync_outbox').get()!.n, 1);
  } finally { db.close(); }
});

test('context remains under the request budget for maximal history, labels and long notes', () => {
  let state = fresh();
  for (let i = 0; i < 70; i++) state = turn(state, food().evidence, reply([{ type: 'add_food', payload: food({ title: 'meal '.repeat(23) }) }], { message: 'm'.repeat(5000) }));
  state.ai.profile.verified_labels = Array.from({ length: 20 }, (_, i) => ({ id: String(i), title: 'meal', unit: 'g', per_100: food().nutrients, evidence: 'e'.repeat(1500) }));
  const req = buildRequest(state, randomUUID(), 'meal', new Date(now));
  assert.ok(JSON.stringify(req.context).length <= 50_000); assert.ok(JSON.stringify(req).length < 100_000);
  assert.equal((req.context.coverage as { truncated: boolean }).truncated, true);
});
