import type { Routine } from '../src/domain/supplements';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { buildEntry, draftFor, EMPTY_GOALS } from '../src/domain/journal';
import { localDate, shiftDay } from '../src/domain/summary';
import { mealTotals } from '../src/domain/meals';
import { cookPortion } from '../src/domain/cooking';
import { applyPlanChange, confirmPlan, planItems, type MealPlan } from '../src/domain/mealPlan';
import { weeklyReport } from '../src/domain/weekly';
import { scheduleFrom, adherence, markDose } from '../src/domain/adherence';
const day = localDate(),
  tomorrow = shiftDay(day, 1);
const rice = { ...draftFor(), title: 'Pirinač', basis: '100' as const, quantity: '300', energy: '353' };
const oil = { ...draftFor(), title: 'Ulje', quantity: '20', energy: '180' };
test('cooked weight scales recipe components, unknowns and per-100 basis once', () => {
  const a = cookPortion([rice], 900, 225);
  assert.equal(a.equivalent, 75);
  assert.equal(mealTotals(a.items).energy, 264.75);
  const withOil = cookPortion([rice, oil], 900, 225);
  assert.equal(withOil.items[1].quantity, '5');
  assert.equal(mealTotals(withOil.items).energy, 309.75);
  assert.equal(mealTotals(withOil.items).fat, null);
  assert.equal(cookPortion([rice], 200, 100).equivalent, 150);
  for (const q of [0, -5, 901, NaN, Infinity]) assert.throws(() => cookPortion([rice], 900, q));
});
test('allow arbitrary future plans but only log on or after the calendar day', () => {
  const after: MealPlan = {
    name: 'Jelo',
    day: tomorrow,
    items: [rice, oil],
    basis: 900,
    quantity: 225,
    unit: 'cooked',
    id: randomUUID(),
    label: 'Ručak',
  };
  const list = applyPlanChange([], { after });
  assert.equal(mealTotals(planItems(list[0])).energy, 309.75);
  assert.throws(() => confirmPlan(after, randomUUID));
  assert.throws(() => applyPlanChange(list, { after }));
  assert.throws(() => applyPlanChange([], { after: { ...after, day: '2027-02-29' } }));
  const second = applyPlanChange(list, { before: after, after: { ...after, quantity: 450, day } });
  const done = confirmPlan(second[0], randomUUID);
  assert.deepEqual(
    done.changes.map((c) => c.entry.quantity),
    [150, 10],
  );
  assert.throws(() => confirmPlan(done.plan.after, randomUUID));
});
test('weekly graph shows open days immediately but only finished days affect the average', () => {
  const dates = ['2025-03-31', '2025-04-01', '2025-04-02', '2025-04-03'];
  const rows = dates.map((date, i) =>
    buildEntry({ ...rice, date, quantity: '100', protein: i ? '7' : '' }, randomUUID()),
  );
  const resolve = (date: string) => ({
    goals: { ...EMPTY_GOALS, energy: date === dates[3] ? null : date === dates[1] ? 400 : 300, protein: 6 },
    type: date === dates[1] ? 'train' : 'rest',
  });
  const closed = [dates[0], dates[1], dates[3]];
  const report = weeklyReport(rows, [], closed, resolve, dates[0], 'energy', day);
  assert.equal(report.count, 2);
  assert.equal(report.total, 6);
  assert.equal(report.average, 3);
  assert.equal(report.days[1].delta, -47);
  assert.equal(report.days[2].delta, 53);
  assert.equal(report.days[2].included, false);
  assert.equal(report.days[3].delta, null);
  assert.equal(weeklyReport(rows, [], closed, resolve, dates[0], 'protein', day).count, 2);
  assert.equal(weeklyReport(rows, [], [], resolve, dates[0], 'energy', day).average, null);
});
test('weekly preview for 1,862 of 3,500 kcal, reopening, unknown macros and empty days', () => {
  const date = '2025-12-18';
  const rows = [
    buildEntry(
      { ...rice, date, quantity: '100', energy: '1862', protein: '170', carbs: '212.5', fat: '' },
      randomUUID(),
    ),
  ];
  const resolve = () => ({
    goals: { ...EMPTY_GOALS, energy: 3500, protein: 180, carbs: 200, fat: 75 },
    type: 'train',
  });
  const week = (finished: string[], key: 'energy' | 'protein' | 'carbs' | 'fat' = 'energy') =>
    weeklyReport(rows, [], finished, resolve, date, key, date);
  const open = week([]);
  assert.equal(open.days[3].actual, 1862);
  assert.equal(open.days[3].delta, -1638);
  assert.equal(open.days[3].included, false);
  assert.equal(open.total, null);
  assert.equal(open.average, null);
  assert.equal(open.count, 0);
  assert.equal(open.days[2].delta, null);
  assert.equal(open.days[4].delta, null);
  const closed = week([date]);
  assert.equal(closed.count, 1);
  assert.equal(closed.total, -1638);
  assert.equal(closed.average, -1638);
  assert.equal(week([]).days[3].delta, -1638);
  assert.equal(week([], 'protein').days[3].delta, -10);
  assert.equal(week([], 'carbs').days[3].delta, 12.5);
  assert.equal(week([date], 'fat').days[3].delta, null);
  assert.equal(week([date], 'fat').count, 0);
});
test('adherence counts due doses, late corrections, schedule changes and skips independently', () => {
  const yesterday = shiftDay(day, -1),
    am = { id: 'a', name: 'C', time: '08:00', quantity: 1, notify: false };
  const pm = { ...am, id: 'b', name: 'Mg', time: '21:00' };
  const list: Routine[] = [am, pm];
  const data = {
    supplements: list,
    routineHistory: scheduleFrom(scheduleFrom([], [am], yesterday), list, day),
  };
  const report = adherence(data, day, '15:00', 7);
  assert.equal(report.due, 2);
  assert.equal(report.unconfirmed, 2);
  assert.equal(report.days.at(-1)?.rows[1].status, 'Kasnije');
  const today = { ...data, ...markDose(data, am, day, 1, day) };
  const skip = { ...today, ...markDose(today, am, yesterday, 'skip', day) };
  assert.equal(adherence(skip, day, '15:00', 7).skipped, 1);
  const fixed = { ...skip, ...markDose(skip, am, yesterday, 2, day) };
  assert.equal(fixed.supplements?.[0].takenOn, day);
  assert.equal(adherence(fixed, day, '15:00', 30).percent, 100);
  assert.equal(adherence(fixed, day, '21:00', 30).percent, 67);
  assert.equal(adherence(fixed, day, '21:00', 30).products[0].percent, 100);
  assert.throws(() => markDose(fixed, pm, tomorrow, 1, day));
  assert.equal(adherence({ supplements: [pm] }, day, '15:00', 30).percent, null);
});
