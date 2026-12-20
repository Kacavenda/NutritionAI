import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeExercises, exerciseLibrary, type AnalysisFilter } from '../src/training/exerciseAnalysis';
import { importPlan } from '../src/training/importPlan';
import type { Block } from '../src/training/model';
import { workbook } from './blockFixture';

const records: AnalysisFilter = { exercise: 'Benč', mode: 'records', reps: 4 };
const header = ['EXERCISE', 'S', 'R', 'LOAD', 'RPE', 'S', 'R', 'LOAD', 'RPE'];
const row = (kg: string, reps = 4, name = 'Benč', sets = 1) => [
  name,
  '3',
  '4',
  '300',
  '9',
  String(sets),
  String(reps),
  kg,
  '7,5',
];

const make = (id: string, ...entries: string[][]): Block => ({
  id,
  readAt: 1,
  source: { name: 'Blok ' + id, provider: 'Excel', link: '' },
  weeks: importPlan(
    workbook({
      name: 'Week 1',
      rows: [header, ...entries, row('800')],
      hiddenRows: [entries.length + 2],
    }),
  ),
});

test('only exact, visible client sets qualify, even if just one of 25 blocks matches', () => {
  const blocks = Array.from({ length: 25 }, (_, i) =>
    make(String(i + 1), row('120', 3), row('', 4), row('175', 4, 'Pauza benč')),
  );
  blocks[1] = make('2', row('125', 4, '  BENC  '), row('140', 2));
  blocks[3].weeks[0].visibleRowsOnly = undefined;
  const a = analyzeExercises(blocks, records);
  assert.deepEqual(a.available, ['2']);
  assert.deepEqual(
    a.timeline.map((r) => r.block.id),
    ['2'],
  );
  assert.deepEqual(
    a.ranking.map(({ row, place }) => [row.block.id, row.score, place]),
    [['2', 125, 1]],
  );
  assert.equal(a.record?.score, 125);
  assert.equal(a.previous, null);
  assert.equal(a.winner?.best?.rpe, 7.5);
  const none = analyzeExercises(blocks, records, ['1', '3', '4']);
  assert.equal(none.winner, undefined);
  assert.deepEqual(none.timeline, []);
  assert.deepEqual(none.ranking, []);
  assert.deepEqual(exerciseLibrary(blocks).find((e) => e.name === 'Benč')?.reps, [2, 3, 4]);
});

test('ranking, timeline and absolute records are independent across page boundaries and ties', () => {
  const blocks = [
    make('4', row('115')),
    make('3', row('112')),
    make('2', row('117'), row('122,5', 4, 'Benč', 3)),
    make('1', row('115')),
    make('10', row('122,5')),
    make('5', row('98')),
    make('6', row('121', 5)),
  ];
  const a = analyzeExercises(blocks, records);
  assert.deepEqual(
    a.timeline.map((r) => r.block.id),
    ['1', '2', '3', '4', '5', '10'],
  );
  assert.deepEqual(
    a.ranking.map(({ row, place }) => [row.block.id, place]),
    [
      ['2', 1],
      ['10', 1],
      ['1', 3],
      ['4', 3],
      ['3', 5],
      ['5', 6],
    ],
  );
  assert.equal(a.winner?.best?.count, 3);
  assert.equal(a.previous, 117);
  const subset = analyzeExercises(blocks, records, ['4', '5']);
  assert.equal(subset.winner?.score, 115);
  assert.equal(subset.record?.score, 122.5);
  assert.equal(subset.record?.block.id, '2');
  const matched = analyzeExercises(blocks, records, ['10']);
  assert.notEqual(matched.winner, matched.record);
  assert.equal(matched.record?.score, matched.winner?.score);
  assert.equal(blocks[0].id, '4');
});

test('1RM uses the best 1–10 rep estimate and keeps a single exact, regardless of the PR filter', () => {
  const a = make('1', row('140', 2), row('148', 1), row('500', 11));
  const b = make('2', row('149', 1));
  const c = make('3', row('100', 10));
  const result = analyzeExercises([a, b, c], { ...records, mode: 'max' });
  assert.equal(result.winner?.score, 140 * (1 + 2 / 30));
  assert.equal(result.winner?.best?.reps, 2);
  assert.equal(result.timeline[1].score, 149);
  assert.equal(result.timeline[2].score, 100 * (1 + 10 / 30));
});

test('volume counts grouped sets once, preserves plan, real zero and missing days and can include all exercises', () => {
  const first = make('1', row('100', 5, 'Benč', 2), row('50', 12, 'Veslanje', 3));
  const second = make('2', row('0', 8));
  const last = make('3', row(''));
  first.weeks.push({ ...last.weeks[0], name: 'Nedelja 2' });
  const blocks = [first, second, last];
  const filter: AnalysisFilter = { ...records, mode: 'volume' };
  const a = analyzeExercises(blocks, filter);
  assert.deepEqual(
    a.timeline.map((r) => r.score),
    [1000, 0, null],
  );
  assert.deepEqual(a.total, { kg: 1000, sets: 3, reps: 18, planned: 12 });
  assert.equal(a.recorded, 2);
  assert.equal(a.timeline[0].weeks[0].entries[0].count, 2);
  assert.equal(a.timeline[0].weeks[1].sets, 0);
  const all = analyzeExercises(blocks, { ...filter, exercise: null, bySets: true }, ['1']);
  assert.equal(all.winner?.score, 5);
  assert.deepEqual(all.total, { kg: 2800, sets: 5, reps: 46, planned: 9 });
  assert.equal(all.timeline[0].weeks[0].kg, 2800);
});
