import { draft, editDraft, modifyDraft, readDraft, suggest } from '../src/domain/goalDraft';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  adjust,
  estimate,
  distribute,
  bounds,
  type Measures,
  type Ratios,
} from '../src/domain/calorieCalculator';
import { editGoals, goalRevision, resolveDay, simplePlan, summaryGoals } from '../src/domain/goalPlan';
import { EMPTY_GOALS } from '../src/domain/journal';
const measures: Measures = { cm: '175', kg: '93', age: '20', sex: 'male', activity: 2, aim: 'lose' };
test('EER coefficients, goal sign, validation and morning measures as decimals', () => {
  const r = estimate(measures);
  assert.ok(!('error' in r));
  assert.equal(r.maintenance, 3409);
  assert.equal(r.energy, 3109);
  assert.deepEqual(r.ratios, [19, 53, 28]);
  const f = estimate({ ...measures, sex: 'female', activity: 1, kg: '80,5', age: '32', aim: 'gain' });
  assert.ok(!('error' in f));
  assert.equal(f.maintenance, Math.round(575.77 - 7.01 * 32 + 6.6 * 175 + 12.14 * 80.5));
  assert.equal(f.delta, Math.round(f.maintenance * 0.1));
  for (const v of [
    { age: '18' },
    { age: '20.5' },
    { kg: '0' },
    { kg: '42' },
    { cm: '1.75' },
    { cm: '' },
    { kg: '1e2' },
    { activity: null },
    { sex: '' as const },
  ])
    assert.ok('error' in estimate({ ...measures, ...v }));
  for (const sex of ['male', 'female'] as const)
    for (const activity of [0, 1, 2, 3] as const) {
      const v = estimate({ ...measures, sex, activity, aim: 'maintain' });
      assert.ok(!('error' in v));
      assert.equal(v.delta, 0);
      assert.notEqual(v.energy, estimate({ ...measures, sex, activity, aim: 'maintain', kg: '89' }).energy);
    }
});
test('slider moves maintain a valid 100% split, carbohydrates use fat first', () => {
  let ratios: Ratios = [19, 53, 28];
  assert.deepEqual(adjust(ratios, 1, 58), [19, 58, 23]);
  assert.deepEqual(adjust(ratios, 1, 65), [15, 65, 20]);
  for (const i of [0, 1, 2] as const)
    for (let v = 0; v <= 100; v++) {
      ratios = adjust(ratios, i, v);
      assert.equal(
        ratios.reduce((a, b) => a + b),
        100,
      );
      ratios.forEach((n, j) => assert.ok(n >= bounds[j][0] && n <= bounds[j][1]));
    }
});
test('all schedules keep exact weekly calories and round grams only for display/storage', () => {
  for (const energy of [1200, 1250, 2100, 3109, 4222])
    for (let n = 0; n <= 7; n++) {
      const { train, rest } = distribute({ energy, ratios: [19, 53, 28] }, n);
      assert.equal(train.energy! * n + rest.energy! * (7 - n), energy * 7);
      assert.ok(rest.energy! >= 1200);
      for (const g of [train, rest])
        assert.ok(Math.abs(g.energy! - (g.protein! * 4 + g.carbs! * 4 + g.fat! * 9)) < 1);
    }
});
test('real workout precedes weekly day, override wins, reset, flat plan, history and stale save', () => {
  const goals = { ...EMPTY_GOALS, energy: 2400, fluids: 3500 };
  const plan = {
    split: true,
    days: [0, 2, 4, 5],
    base: goals,
    train: { ...goals, energy: 3000 },
    rest: { ...goals, energy: 2600 },
  };
  const day = '2026-10-14';
  const first = editGoals({ goals }, { plan, expected: goalRevision({ goals }) }, day);
  assert.equal(resolveDay(first, '2026-10-13', true).goals.energy, 2400);
  assert.equal(resolveDay(first, day, false).goals.energy, 3000);
  assert.equal(resolveDay(first, '2026-10-15', false).goals.energy, 2600);
  assert.equal(resolveDay(first, '2026-10-15', true).goals.energy, 3000);
  const manual = editGoals(first, { day, choice: 'rest', expected: goalRevision(first) }, day);
  assert.equal(resolveDay(manual, day, true).goals.energy, 2600);
  assert.equal(resolveDay(manual, '2026-10-16', false).type, 'train');
  assert.equal(first.goals.energy, 2828.6);
  assert.equal(summaryGoals({ ...plan, rest: EMPTY_GOALS }).energy, null);
  assert.throws(() => editGoals(manual, { day, choice: 'auto', expected: goalRevision(first) }));
  const reset = editGoals(manual, { day, choice: 'auto', expected: goalRevision(manual) }, day);
  assert.equal(resolveDay(reset, day, true).type, 'train');
  const flat = editGoals(manual, { plan: simplePlan(goals), expected: goalRevision(manual) }, '2026-10-15');
  assert.equal(resolveDay(flat, day, true).type, 'rest');
  assert.equal(resolveDay(flat, '2026-10-15', true).type, null);
});

const flat = { energy: 3125, protein: 171.9, carbs: 414.1, fat: 86.8, fluids: 4000 };
const days = [0, 2, 3, 5];
test('flat manual goals split immediately, rebalance either input without drift and keep the original macros', () => {
  const start = draft({ ...simplePlan(flat), days });
  const split = modifyDraft(start, { split: true });
  assert.equal(split.train.energy, '3287');
  assert.equal(split.rest.energy, '2909');
  assert.equal(split.rest.protein, '160');
  assert.equal(split.train.protein, '180.8');
  let d = split;
  for (const input of ['', '2', '28', '285', '2850']) d = editDraft(d, 'rest', 'energy', input);
  assert.deepEqual(d.rest, { energy: '2850', protein: '156.8', carbs: '377.6', fat: '79.2' });
  assert.deepEqual(d.train, { energy: '3331.25', protein: '183.2', carbs: '441.4', fat: '92.5' });
  assert.equal(summaryGoals(readDraft(d)).energy, 3125);
  assert.equal(d.fluids, '4000');
  const train = editDraft(d, 'train', 'energy', '3250');
  assert.deepEqual(train.rest, { energy: '2958.33', protein: '162.7', carbs: '392', fat: '82.2' });
  assert.deepEqual(train.train, { energy: '3250', protein: '178.8', carbs: '430.6', fat: '90.3' });
  assert.equal(summaryGoals(readDraft(train)).energy, 3125);
  const revised = modifyDraft(train, { days: days.slice(0, 3) });
  assert.equal(revised.train.energy, '3250');
  assert.equal(revised.rest.energy, '3031.25');
  const invalid = editDraft(train, 'train', 'energy', '6000');
  assert.throws(() => readDraft(invalid));
  assert.deepEqual(editDraft(invalid, 'rest', 'energy', '2850'), d);
  assert.deepEqual(start.base, d.base);
});
test('saved flat copies recover the old target in the editable draft only', () => {
  const legacy = {
    ...simplePlan(flat),
    split: true,
    days,
    base: { ...flat, energy: 3007.1 },
    rest: { ...flat, energy: 2850 },
  };
  const opened = draft(legacy);
  assert.equal(opened.train.energy, '3331.25');
  assert.equal(opened.rest.energy, '2850');
  assert.equal(legacy.base.energy, 3007.1);
  assert.equal(legacy.train.energy, 3125);
  assert.equal(summaryGoals(readDraft(opened)).energy, 3125);
});
test('adjusted slider split and manually edited ratios survive calorie edits and rescheduling', () => {
  const d = modifyDraft(draft(simplePlan(flat)), { split: true, days });
  const chosen = suggest(d, { energy: 3000, ratios: [20, 60, 20] });
  const result = editDraft(chosen, 'rest', 'energy', '2800');
  assert.deepEqual(result.train, { energy: '3150', protein: '157.5', carbs: '472.5', fat: '70' });
  assert.equal(result.rest.carbs, '420');
  const custom = editDraft(result, 'train', 'protein', '200');
  const changed = editDraft(custom, 'rest', 'energy', '2700');
  assert.equal(changed.rest.protein, '135');
  assert.ok(Number(changed.train.protein) > 190);
  assert.equal(summaryGoals(readDraft(changed)).energy, 3000);
  for (let i = 1; i <= 6; i++) {
    const scheduled = modifyDraft(result, { days: Array.from({ length: i }, (_, j) => j) });
    assert.equal(scheduled.rest.energy, '2800');
    assert.equal(summaryGoals(readDraft(scheduled)).energy, 3000);
  }
});
test('single-type schedules keep the full weekly average and a distinct override', () => {
  for (const count of [0, 7]) {
    const edited = modifyDraft(draft(simplePlan(flat)), {
      split: true,
      days: Array.from({ length: count }, (_, j) => j),
    });
    assert.equal(summaryGoals(readDraft(edited)).energy, 3125);
    assert.ok(Number(edited.train.energy) > Number(edited.rest.energy));
    const single = editDraft(edited, count ? 'train' : 'rest', 'energy', '2900');
    assert.equal(summaryGoals(readDraft(single)).energy, 2900);
    assert.notEqual(single.train.fat, single.rest.fat);
  }
});

test('weekly budget and macro totals hold for varying energy inputs on either side of every mixed week', () => {
  for (const energy of [1827, 2100, 2694.5, 3230, 4421])
    for (let count = 1; count < 7; count++) {
      const days = Array.from({ length: count }, (_, i) => i);
      const start = modifyDraft(draft(simplePlan({ ...EMPTY_GOALS, energy })), { split: true, days });
      for (const column of ['train', 'rest'] as const)
        for (const delta of [-235, -57.5, 0, 48.25, 93]) {
          const input = energy + delta;
          const changed = editDraft(start, column, 'energy', String(input).replace('.', ','));
          const plan = readDraft(changed);
          assert.equal(plan[column].energy, input);
          assert.ok(
            Math.abs(plan.train.energy! * count + plan.rest.energy! * (7 - count) - energy * 7) <= 0.031,
          );
          for (const g of [plan.train, plan.rest]) {
            assert.ok(Math.abs(4 * g.protein! + 4 * g.carbs! + 9 * g.fat! - g.energy!) < 1);
          }
        }
    }
});
test('first entry in an empty plan, weighted reverse edit, equal targets and a saved pinned column', () => {
  const start = modifyDraft(draft(simplePlan(EMPTY_GOALS)), { split: true, days });
  let d = start;
  for (const input of ['2', '24', '244', '2447']) d = editDraft(d, 'rest', 'energy', input);
  const before = summaryGoals(readDraft(d)).energy;
  assert.ok(before && before > 2447);
  const next = editDraft(d, 'train', 'energy', String(before + 87));
  assert.equal(summaryGoals(readDraft(next)).energy, before);
  const same = editDraft(next, 'train', 'energy', String(before));
  const state = { goals: EMPTY_GOALS };
  const saved = editGoals(state, { expected: goalRevision(state), plan: readDraft(same) });
  const reopened = draft(saved.goalBook!.versions.at(-1)!);
  assert.equal(reopened.train.energy, reopened.rest.energy);
  assert.equal(reopened.pinned, 'train');
});
test('entering the rest target before marking the training days uses the original weekly goal', () => {
  const split = modifyDraft(draft(simplePlan(flat)), { split: true });
  const rest = editDraft(split, 'rest', 'energy', '2720');
  assert.equal(summaryGoals(readDraft(rest)).energy, 2720);
  const revised = modifyDraft(rest, { days: [1, 3, 6] });
  assert.equal(revised.train.energy, '3665');
  assert.equal(revised.rest.energy, '2720');
  assert.equal(summaryGoals(readDraft(revised)).energy, 3125);
});
