import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foods, findFoods, portionFor } from '../src/catalog/foods';
import {
  elapsed,
  estimate,
  freshTraining,
  parseSet,
  pause,
  planDate,
  results,
  safeSource,
} from '../src/training/model';
import { localDate } from '../src/domain/summary';

test('catalog matches Serbian food names, quantities and serving units', () => {
  assert.ok(foods.length > 233);
  const [chicken] = findFoods('Belo meso');
  assert.equal(foods[chicken][0], 'Pileće belo meso bez kože');
  assert.deepEqual(portionFor(foods[chicken], 200), { energy: 202, protein: 46, carbs: 0, fat: 2 });
  assert.equal(portionFor(foods[findFoods('celo jaje')[0]], 2).energy, 122);
  assert.equal(foods[findFoods('ovsene pahuljice')[0]][0], 'Ovsene pahuljice');
  for (const food of foods)
    assert.ok(food.slice(2, 6).every((v) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0)));
});
test('workouts validate weight, repetitions and optional RPE', () => {
  assert.deepEqual(parseSet('77,5', '8', '7.5'), { kg: 77.5, reps: 8, rpe: 7.5 });
  assert.deepEqual(parseSet('0', '10', ''), { kg: 0, reps: 10, rpe: null });
  for (const [kg, reps, rpe] of [
    ['', '5', '8'],
    ['80', '5.2', ''],
    ['30', '0', '8'],
    ['70', '3', '11'],
    ['-5', '2', '8'],
  ])
    assert.equal(parseSet(kg, reps, rpe), null);
  assert.equal(estimate(110, 1), 110);
});
test('pause freezes workout duration and rest timer, including after reload', () => {
  const initial = { ...freshTraining(true, '2026-10-14').history[0], started: 10000, breakUntil: 120000 };
  const paused = pause(initial, 40000);
  assert.equal(elapsed(paused, 80000), 30);
  const resumed = pause(JSON.parse(JSON.stringify(paused)), 90000);
  assert.equal(elapsed(resumed, 100000), 40);
  assert.equal(resumed.breakUntil, 170000);
});
test('training trends use only completed sets for the requested exercise, grouped per day', () => {
  const history = freshTraining(true, '2026-10-14').history;
  const name = history[0].moves[0].name;
  assert.deepEqual(
    results(history, name, 0).map((x) => x.value),
    [115, 115, 115, 120],
  );
  assert.equal(results([...history, history[0]], name, 1).at(-1)?.value, 3600);
  assert.equal(results(history, name, 2).at(-1)?.value, 140);
  assert.deepEqual(results(history, 'Druga vežba', 0), []);
  const personal = freshTraining(false, '2026-10-14');
  assert.deepEqual(personal.history, []);
  assert.deepEqual(personal.plan, {});
  assert.equal(personal.source, undefined);
});
test('training link validation checks format locally and rejects misleading Google links', () => {
  assert.equal(safeSource('https://docs.google.com/spreadsheets/d/example/edit', 'Google Sheets'), true);
  assert.equal(safeSource('https://1drv.ms/x/example', 'Excel'), true);
  for (const bad of [
    'http://docs.google.com/spreadsheets/d/example',
    'https://docs.google.com.invalid/spreadsheets/d/example',
    'https://guest@docs.google.com/spreadsheets/d/example',
    'not a link',
  ])
    assert.equal(safeSource(bad, 'Google Sheets'), false);
  assert.equal(planDate('2026-02-31'), localDate());
  assert.equal(planDate('2030-05-01'), '2030-05-01');
});
