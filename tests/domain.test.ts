import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoSnapshot, testEntries } from '../src/domain/demo';
import { dailySummary, localDate, morningSummary, weekDates } from '../src/domain/summary';

test('a caloric beverage contributes energy and fluid exactly once, even if repeated by identity', () => {
  const row = testEntries(new Date('2026-10-14T10:00:00Z')).consumption[0];
  const summary = dailySummary([row, row], '2026-10-14');
  assert.equal(summary.energy.known, 120);
  assert.equal(summary.fluidMl, 250);
  assert.equal(summary.waterMl, 0);
});
test('unknown nutrients stay incomplete and deleted/unconfirmed/other-day rows are excluded', () => {
  const row = testEntries(new Date('2026-10-14T10:00:00Z')).consumption[0];
  const summary = dailySummary([
    { ...row, protein_g: null }, { ...row, id: 'deleted', deleted_at: '2026-10-14' },
    { ...row, id: 'unconfirmed', confirmed_intake: 0 }, { ...row, id: 'other-day', local_date: '2026-10-13' },
  ], '2026-10-14');
  assert.equal(summary.count, 1);
  assert.deepEqual(summary.protein, { known: 0, missing: 1 });
});
test('morning calculations exclude night, unknown, deleted, future and out-of-window records', () => {
  const { weights } = demoSnapshot('2026-10-14');
  const base = weights[6];
  const summary = morningSummary([...weights,
    { ...base, id: 'night', period: 'night', weight_kg: 99 },
    { ...base, id: 'unknown', period: 'unknown', weight_kg: 100 },
    { ...base, id: 'deleted', deleted_at: '2026-10-14', weight_kg: 110 },
    { ...base, id: 'future', local_date: '2026-10-15', measured_at: '2026-10-15T06:00:00Z', weight_kg: 120 },
    { ...base, id: 'old', local_date: '2026-10-01', measured_at: '2026-10-01T06:00:00Z', weight_kg: 130 },
  ], '2026-10-14');
  assert.equal(summary.latest?.weight_kg, 73.4);
  assert.equal(summary.week.length, 7);
  assert.ok(Math.abs(summary.change! + 0.8) < 0.0001);
  assert.equal(morningSummary([{ ...base, period: 'unknown' }], '2026-10-14').latest, null);
});
test('duplicate morning readings use the latest measurement for each date; sparse data has no false trend', () => {
  const row = demoSnapshot('2026-10-14').weights[6];
  const summary = morningSummary([row, { ...row, id: 'second', measured_at: '2026-10-14T07:00:00Z', weight_kg: 73.3 }], '2026-10-14');
  assert.equal(summary.week.length, 1);
  assert.equal(summary.latest?.weight_kg, 73.3);
  assert.equal(summary.change, null);
});
test('calendar grouping uses Europe/Belgrade through midnight and daylight saving boundaries', () => {
  assert.equal(localDate(new Date('2026-10-14T22:30:00Z')), '2026-10-15');
  assert.equal(localDate(new Date('2026-12-14T23:30:00Z')), '2026-12-15');
  assert.equal(localDate(new Date('2026-03-29T01:30:00Z')), '2026-03-29');
  assert.deepEqual(weekDates('2026-10-14'), ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18']);
});
