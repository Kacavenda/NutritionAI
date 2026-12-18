import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { buildEntry, draftFor } from '../src/domain/journal';
import { dailySummary, localDate, shiftDay } from '../src/domain/summary';
import { doseValues, recordDose, type Routine } from '../src/domain/supplements';
import { microDiary } from '../src/domain/micronutrients';
import { mealEntries, mealGroups, scaledIngredient, ingredientFrom, mealTotals } from '../src/domain/meals';
const day = localDate(),
  yesterday = shiftDay(day, -1);
const r: Routine = {
  id: '1',
  time: '10:00',
  notify: false,
  name: 'Test',
  quantity: 2,
  basis: 2,
  unit: 'Kapsula',
  values: { Magnezijum: 200, Kalijum: 0, 'Vitamin D': 8 },
};
test('only actual doses count, corrections replace rather than add, and dates stay independent', () => {
  assert.deepEqual(doseValues(r, 1), { Magnezijum: 100, Kalijum: 0, 'Vitamin D': 4 });
  assert.throws(() => doseValues({ ...r, basis: 0 }));
  assert.throws(() => doseValues(r, 0));
  const first = recordDose([r], [], r, yesterday, 1);
  const next = recordDose(first.supplements, first.doses, { ...r, values: { Magnezijum: 400 } }, day, 1);
  const corrected = recordDose(next.supplements, next.doses, next.doses[1], day, 1.5);
  assert.equal(corrected.doses.length, 2);
  const totals = microDiary([], yesterday, day, corrected.doses);
  assert.equal(totals('Magnezijum', yesterday).amount, 100);
  assert.equal(totals('Kalijum', yesterday).amount, 0);
  assert.equal(totals('Magnezijum').amount, 300);
  assert.equal(totals('Kalijum').amount, null);
  assert.equal(corrected.supplements[0].quantity, 2);
  const undo = recordDose(corrected.supplements, corrected.doses, r, day, null);
  assert.deepEqual(undo.doses, first.doses);
  assert.equal(undo.supplements[0].takenOn, undefined);
});
test('one nutrient each from food, beverage and a dose and incomplete label coverage', () => {
  const chicken = buildEntry(
    { ...draftFor(), title: 'Pileće belo meso bez kože', quantity: '150' },
    randomUUID(),
  );
  const water = buildEntry(
    {
      ...draftFor(undefined, day, 'beverage'),
      title: 'Aqua Viva negazirana voda',
      quantity: '500',
      source: 'water',
    },
    randomUUID(),
  );
  const a = recordDose([r], [], r, day, 1);
  const b = recordDose([], a.doses, { ...r, id: '2', values: {} }, day, 1);
  const totals = microDiary([chicken, chicken, water], day, day, [...b.doses, ...a.doses])('Magnezijum');
  assert.equal(totals.amount, 151.5);
  assert.equal(totals.count, 4);
  assert.equal(totals.available, 3);
});
test('recipe totals scale a whole portion once, per-100 beverage once, retain unknowns and avoid moving source', () => {
  const egg = buildEntry(
    {
      ...draftFor(undefined, yesterday),
      title: 'Test',
      unit: 'portion',
      quantity: '2',
      meal: 'Primer',
      energy: '160',
    },
    randomUUID(),
  );
  const milk = buildEntry(
    {
      ...draftFor(undefined, yesterday, 'beverage'),
      title: 'Mleko',
      basis: '100',
      quantity: '400',
      meal: 'Primer',
      energy: '55',
    },
    randomUUID(),
  );
  const ingredients = [egg, milk].map(ingredientFrom);
  const half = ingredients.map((i) => scaledIngredient(i, 0.5));
  assert.equal(mealTotals(half).energy, 190);
  assert.equal(mealTotals(half).fat, null);
  const rows = mealEntries(half, day, 'Kopija', randomUUID).map((r) => r.entry);
  assert.equal(rows[0].quantity, 1);
  assert.notEqual(rows[0].id, egg.id);
  assert.equal(dailySummary(rows, day).energy.known, 190);
  assert.equal(dailySummary(rows, day).fluidMl, 200);
  assert.equal(mealGroups([egg, milk, ...rows], yesterday).get('Primer')?.length, 2);
  assert.equal(mealGroups([egg, milk, ...rows], day).get('Kopija')?.length, 2);
  assert.equal(milk.fluid_ml, 400);
  assert.throws(() => mealEntries([], day, 'X', randomUUID));
});
