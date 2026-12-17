import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dateWindow,
  difference,
  moveFor,
  previousMove,
  results,
  sortedHistory,
  startWorkout,
} from '../src/training/model';

const name = 'Čučanj';
function workout(day: string, id: string, values: number[][], time = 0) {
  const m = moveFor(name, 0);
  m.sets = values.map(([kg, reps]) => ({ kg, reps, rpe: null }));
  return startWorkout(id, day, [m, moveFor('Benč', 1)], undefined, Date.parse(day) + time);
}
const first = workout('2025-12-31', 'first', [
  [80, 8],
  [90, 5],
]);
const second = workout('2026-01-06', 'second', [
  [80, 10],
  [95, 5],
  [105, 1],
]);
const third = workout('2026-01-06', 'third', [[80, 7]], 500);
const next = workout('2026-01-07', 'next', [[115, 1]]);
const history = [third, next, first, second];
const week = dateWindow(7, second.day);

test('training windows include both ends, cross years, and exclude later sessions', () => {
  assert.equal(week.from, first.day);
  assert.equal(dateWindow(30, '2024-03-29').from, '2024-02-29');
  assert.equal(dateWindow(90, '2026-03-31').from, '2026-01-01');
  assert.deepEqual(
    results(history, name, 0, week).map((v) => v.day),
    [first.day, second.day],
  );
  assert.equal(results(history, name, 0, dateWindow(0, next.day)).length, 3);
  assert.deepEqual(results(history, 'Benč', 0), []);
});
test('per-day volume includes each matching workout exactly once and preserves source references', () => {
  const row = results(history, name, 1, week)[1];
  assert.equal(row.value, 80 * 17 + 95 * 5 + 105);
  assert.deepEqual(row.workouts, [third, second]);
  assert.equal(row.sets.length, 4);
  assert.equal(results(history, name, 2, week)[1].best, second.moves[0].sets[1]);
});
test('equal reps and equal load compare only matching sets and handle zero safely', () => {
  const series = results(history, name, 0, { ...week, reps: 5 });
  assert.deepEqual(
    series.map((v) => v.value),
    [90, 95],
  );
  assert.deepEqual(series[1].workouts, [second]);
  assert.equal(series[1].best, second.moves[0].sets[1]);
  assert.equal(difference(series)?.delta, 5);
  const reps = results(history, name, 3, { ...week, kg: 80 });
  assert.deepEqual(difference(reps), { delta: 2, percent: 25 });
  const zero = workout('2025-11-01', 'body', [[0, 10]]);
  assert.equal(difference(results([zero, first], name, 0))?.percent, null);
  assert.equal(results([zero, first], name, 3, { kg: 0 })[0].value, 10);
  assert.equal(difference([]), null);
  assert.equal(difference(series.slice(1)), null);
});
test('backdated sessions and same-day ordering respect time without mutating storage', () => {
  assert.deepEqual(sortedHistory(history), [next, third, second, first]);
  assert.equal(previousMove(history, third, name), second.moves[0]);
  assert.equal(previousMove(history, first, name), undefined);
  assert.equal(history[0], third);
});
