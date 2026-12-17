import { insertPoint, point, trainingNumber } from '../src/domain/decimalInput';
import test from 'node:test';
import assert from 'node:assert/strict';
import { samplePlan, workbook } from './blockFixture';
import { importPlan } from '../src/training/importPlan';
import {
  asMove,
  comparisonDraft,
  duplicate,
  removeBlock,
  selectedBlock,
  stepFields,
  sourceLine,
  stepLabel,
  storeBlock,
} from '../src/training/blocks';
import { freshTraining, startWorkout, type Block } from '../src/training/model';
import { download, resolveLink } from '../src/training/source';

const makeBlock = (n: number): Block => ({
  id: String(n),
  source: {
    name: 'Blok ' + n,
    blockId: String(n),
    provider: 'Google Sheets',
    link: 'https://docs.google.com/spreadsheets/d/test' + n + '/edit?gid=55#gid=55',
  },
  weeks: importPlan(samplePlan('$name')),
  readAt: n,
});

test('Google Sheets imports the whole file independent of gid, Drive and Excel are distinct download sources', () => {
  const b = makeBlock(1);
  assert.equal(
    resolveLink(b.source.link)?.url,
    'https://docs.google.com/spreadsheets/d/test1/export?format=xlsx',
  );
  assert.equal(duplicate([b], 'https://drive.google.com/file/d/test1/view')?.id, '1');
  assert.equal(duplicate([b], 'https://docs.google.com/spreadsheets/u/0/d/test1/edit#gid=999')?.id, '1');
  assert.equal(duplicate([b], b.source.link, b.id), undefined);
  assert.equal(resolveLink('https://1drv.ms/x/s!example')?.url, 'https://1drv.ms/x/s!example?download=1');
  assert.equal(resolveLink('https://example.org/some.xlsx?token=signed')?.provider, 'Excel');
  for (const bad of [
    'http://example.org/b.xlsx',
    'https://127.0.0.1/b.xlsx',
    'https://docs.google.com.x.test/spreadsheets/d/t/edit',
    'https://docs.google.com/spreadsheets/d/t/unknown',
    'https://u:p@example.org/x.xlsx',
  ])
    assert.equal(resolveLink(bad), undefined);
});

test('realistic split, repeated rows, cached formula, rich strings, date ranges and actuals are independent', () => {
  const [a, b] = makeBlock(1).weeks;
  assert.deepEqual(Object.keys(a.days), ['0', '2']);
  assert.equal(a.days[2][0].name, 'Benč');
  const row = a.days[0][0];
  assert.equal(row.name, 'High Bar Squat');
  assert.equal(row.steps[1].tempo, 'Kontrola');
  assert.deepEqual(row.results, [{ kg: 95, reps: 5, rpe: 8 }]);
  const m = asMove(row);
  assert.equal(m.target, 3);
  assert.deepEqual(m.sets, []);
  assert.deepEqual(stepFields(m, 0), ['100', '5', '7']);
  assert.deepEqual(stepFields(m, 2), ['87.5', '6', '']);
  assert.equal(b.days[4][0].steps[0].reps, '6–9');
  assert.deepEqual(stepFields(asMove(b.days[4][0]), 0), ['85', '', '7']);
});

test('invalid, hidden or non-training sheets cannot fill the plan', () => {
  assert.throws(() => importPlan(new Uint8Array([60, 45])), /Excel/);
  const rows = [
    ['Dan', 'Vežba', 'S × R', 'Težina'],
    ['Dan 2', 'Zgib', '3x8', '5'],
  ];
  assert.throws(
    () => importPlan(workbook({ name: 'Dnevnik', rows }, { name: 'Week 1', rows, hidden: true })),
    /Nema prepoznatih/,
  );
  const [w] = importPlan(workbook({ name: 'Blok', rows }));
  assert.equal(w.numbered, true);
  assert.equal(w.days[1][0].steps[0].count, 3);
});

test('25 blocks, offline reload, switch, replace and remove retain the active workout and local plan', () => {
  const data = freshTraining(false, '2026-10-14');
  data.plan[0] = ['Original'];
  for (let i = 25; i >= 1; i--) Object.assign(data, storeBlock(data, makeBlock(i), false));
  assert.equal(data.blocks.length, 25);
  assert.equal(selectedBlock(data)?.id, '25');
  const active = startWorkout(
    'session',
    '2026-10-14',
    [asMove(data.blocks[0].weeks[0].days[0][0])],
    data.source,
  );
  data.active = active;
  Object.assign(data, storeBlock(data, makeBlock(4), true));
  assert.equal(data.blocks.length, 25);
  assert.equal(selectedBlock(JSON.parse(JSON.stringify(data)))?.id, '4');
  Object.assign(data, removeBlock(data, '4'));
  assert.equal(data.active.sourceRef?.blockId, '25');
  assert.equal(data.plan[0][0], 'Original');
  assert.equal(data.history.length, 0);
  const message = comparisonDraft(data.blocks, 'high bar squat');
  assert.match(message, /Blok 25 \| 1 \| 95×5 \| 475/);
  assert.ok(!message.includes('https') && !message.includes('100×5'));
  assert.ok(message.length < 2000 && message.includes('Blok 1 |'));
  assert.equal(comparisonDraft(data.blocks, 'Benč'), '');
});
test('download preserves signed Excel URLs, rejects oversized data and skips cancelled requests', async (t) => {
  const sheet = samplePlan();
  const url = 'https://example.org/plan.xlsx?signature=example';
  const net = t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    assert.equal(input, url);
    assert.equal(init.credentials, 'omit');
    return new Response(new Uint8Array(sheet), { headers: { 'content-length': '13000000' } });
  });
  const controller = new AbortController();
  await assert.rejects(download(url, controller.signal), /12 MB/);
  controller.abort();
  await assert.rejects(download(url, controller.signal), /prekinuto/);
  assert.equal(net.mock.calls.length, 1);
});
test('range first, no row labels, no invented load from reps, exact weights and results remain distinct', () => {
  const p = { row: 100, count: 1, reps: '5', range: '140-150', effort: '6', tempo: 'Snaga', video: 'DA' };
  assert.equal(stepLabel(p), 'Raspon (140–150 kg) · 1 × 5 · RPE 6 · Snaga · Video DA');
  assert.match(stepLabel({ ...p, load: '147.5' }), /^Raspon \(140–150 kg\) · 147\.5 kg · 1 × 5/);
  assert.match(stepLabel({ ...p, range: '?', load: '165' }), /^165 kg · Raspon \(\?\) · 1 × 5/);
  assert.match(stepLabel({ ...p, range: '3', reps: '3' }), /^Raspon \(\?\) · 1 × 3/);
  assert.match(stepLabel({ ...p, range: undefined }), /^Raspon \(\?\) · 1 × 5/);
  assert.equal(stepLabel({ count: 1, reps: '6–9', range: '6-9' }), 'Raspon (?) · 1 × 6–9');
  assert.equal(
    sourceLine({ count: 1, reps: '5', client: { load: '142.5' } }),
    'Raspon (?) · 1 × 5\nKlijent · 142.5 kg',
  );
  const [week] = importPlan(
    workbook({
      name: 'Week 1',
      rows: [
        ['Dan', 'Vežba', 'S', 'R', 'Load range', 'LOAD'],
        ['Četvrtak', 'Vežba', '1', '6-9', '6-9', '7.5'],
      ],
    }),
  );
  assert.equal(stepLabel(week.days[3][0].steps[0]), 'Raspon (6–9 kg) · 7.5 kg · 1 × 6-9');
});
test('decimal key supports inserting and replacing at cursor, preserves precision and rejects two points', () => {
  assert.equal(point('6,5'), '6.5');
  assert.deepEqual(insertPoint('1455', 3, 3), { value: '145.5', cursor: 4 });
  assert.deepEqual(insertPoint('', 0, 0), { value: '0.', cursor: 2 });
  assert.deepEqual(insertPoint('6.5', 1, 2), { value: '6.5', cursor: 2 });
  assert.equal(insertPoint('6.5', 3, 3), undefined);
  assert.equal(insertPoint('100', 3, 3, 3), undefined);
  assert.equal(trainingNumber(112.125), '112.125');
  assert.equal(trainingNumber(1020.5), '1020.5');
  assert.equal(
    stepLabel({ count: 1, reps: '3', load: '142,5', effort: '7,5' }),
    '142.5 kg · 1 × 3 · RPE 7.5',
  );
});
