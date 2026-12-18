import { readBlockBatch, receiveBlocks } from '../src/training/receivedBlocks';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sheetLines,
  checkSheets,
  addReady,
  blockSummary,
  readyBlocks,
  blockCount,
} from '../src/training/blockBatch';
import { compareBlocks, exercises, weightChange } from '../src/training/comparison';
import { saveFolder, removeFolder, folderError } from '../src/training/blockFolders';
import { removeBlock } from '../src/training/blocks';
import { freshTraining, type Block } from '../src/training/model';
import { importPlan } from '../src/training/importPlan';
import { samplePlan, workbook } from './blockFixture';

const link = (n: number) => 'https://docs.google.com/spreadsheets/d/mock' + n + '/edit';
const empty = () => freshTraining(false, '2026-10-14');
const block = (n: number): Block => ({
  id: 'b' + n,
  source: { name: 'Blok ' + n, blockId: 'b' + n, link: link(n), provider: 'Google Sheets' },
  readAt: 1,
  weeks: importPlan(samplePlan()),
});
test('batch preserves selected block, pairing and history, skips duplicates and only commits checked rows', async () => {
  const active = { ...block(25), live: true, grant: 'test' };
  const state = { ...empty(), blocks: [active], source: active.source };
  const lines = sheetLines(
    [
      'Blok 24 ' + link(24),
      'Blok 25 ' + link(25) + '#gid=123',
      link(24) + '?gid=2',
      'Blok 24 ' + link(9),
      'bad link',
      '7 ' + link(7),
    ].join('\r\n'),
  );
  let reads = 0;
  const rows = await checkSheets(
    lines,
    state.blocks,
    new AbortController().signal,
    () => String(reads),
    () => {},
    async (link) => {
      reads++;
      if (link.includes('mock7')) throw new Error('private detail');
      return samplePlan();
    },
  );
  assert.equal(reads, 2);
  assert.deepEqual(
    rows.map((r) => r.status),
    ['ready', 'existing', 'repeated', 'issue', 'issue', 'issue'],
  );
  assert.ok(!JSON.stringify(rows).includes('private detail'));
  assert.equal(state.blocks.length, 1);
  const next = { ...state, ...addReady(state, rows) };
  assert.equal(next.blocks.length, 2);
  assert.equal(next.source, state.source);
  assert.equal(next.blocks[0], active);
  assert.equal(next.blocks[1].live, undefined);
  assert.equal(next.blocks[1].grant, undefined);
  assert.equal(next.history, state.history);
  assert.equal(addReady(next, rows), undefined);
  assert.equal(addReady({ ...state, blocks: [block(24)] }, rows), undefined);
});
test('25 links in order, only visible rows, no partial results after a cancelled read', async () => {
  const lines = sheetLines(Array.from({ length: 25 }, (_, i) => link(i + 1)).join('\n'));
  let n = 0;
  const cancel = new AbortController();
  const rows = await checkSheets(
    lines,
    [],
    cancel.signal,
    () => String(++n),
    (r) => assert.equal(r.length, n),
    async () => samplePlan(),
  );
  assert.equal(readyBlocks(rows).length, 25);
  assert.equal(addReady(empty(), rows)?.source?.name, 'Blok 25');
  assert.equal(blockCount(rows.length), '25 blokova');
  assert.equal(blockCount(22), '22 bloka');
  await assert.rejects(
    checkSheets(
      [...lines, lines[0]],
      [],
      cancel.signal,
      () => '',
      () => {},
    ),
  );
  const interrupted = await checkSheets(
    lines,
    [],
    cancel.signal,
    () => '',
    () => assert.fail(),
    async () => {
      cancel.abort();
      return samplePlan();
    },
  );
  assert.deepEqual(interrupted, []);
});
test('all five rep filters use exact logged reps, respect worksheet visibility, and keep missing data out of the change', () => {
  const make = (n: number, delta: number): Block => {
    const rows = [
      ['TRENER', '', '', '', '', 'KLIJENT'],
      ['EXERCISE', 'S', 'R', 'LOAD', 'RPE', 'S', 'R', 'LOAD', 'RPE'],
      ...[1, 2, 3, 4, 5].map((r) => [
        'Competition Squat',
        '3',
        String(r),
        '300',
        '10',
        '2',
        String(r),
        String(100 + r + delta),
        '7.5',
      ]),
      ['Competition Squat', '1', '3', '300', '10', '1', '3', '93', ''],
      ['Competition Squat', '1', '3', '300', '10', '1', '3', '112', '6'],
      ['Competition Squat', '1', '3', '300', '10', '1', '3', '800', '10'],
      ['Competition Squat', '1', '3', '300', '10', '1', '', '350', '8'],
      ['Paused Squat', '1', '3', '301', '10', '1', '3', '500', '8'],
    ];
    return {
      ...block(n),
      weeks: importPlan(
        workbook({ name: 'Week 1', rows, hiddenRows: [10] }, { name: 'Week 2', rows, hidden: true }),
      ),
    };
  };
  const a = make(1, 0),
    b = make(2, 15);
  assert.deepEqual(blockSummary(a), { weeks: 1, days: 1, planned: 19, results: 13 });
  assert.equal(exercises([a, b], 3).length, 2);
  for (const r of [1, 2, 3, 4, 5]) {
    const result = compareBlocks([b, a], ' competition  SQUAT ', r);
    assert.equal(result[0].block, a);
    assert.equal(result[0].kg, r === 3 ? 112 : 100 + r);
    assert.equal(result[0].average, r === 3 ? 7 : 7.5);
    assert.equal(result[0].done, r === 3 ? 4 : 2);
    assert.equal(result[0].planned, r === 3 ? 6 : 3);
    assert.equal(weightChange(result), r === 3 ? 6 : 15);
  }
  assert.equal(weightChange(compareBlocks([a, b], 'Paused Squat', 3)), 0);
  const blank = block(3);
  const missing = compareBlocks([a, b, blank], 'Competition Squat', 3);
  assert.equal(weightChange(missing), null);
  assert.equal(missing[2].kg, null);
  assert.equal(missing[2].average, null);
});
test('folder membership is exclusive, stable on rename and pruned on block deletion', () => {
  const state = { ...empty(), blocks: [block(1), block(2)] };
  const first = { id: 'a', name: ' Pripreme ', blockIds: ['b1', 'b1', 'b2'] };
  const next = { ...state, ...saveFolder(state, first) };
  assert.deepEqual(next.blockFolders, [{ ...first, name: 'Pripreme', blockIds: ['b1', 'b2'] }]);
  assert.ok(folderError(next, { ...first, id: 'b', name: 'Drugi' }));
  assert.equal(saveFolder(next, { ...first, id: 'b', blockIds: [] }), undefined);
  assert.equal(saveFolder(next, { ...first, blockIds: ['unknown'] }), undefined);
  const renamed = { ...next, ...saveFolder(next, { ...first, name: 'Novo' }) };
  assert.equal(renamed.blockFolders?.length, 1);
  assert.equal(renamed.blockFolders?.[0].name, 'Novo');
  assert.deepEqual(removeBlock(renamed, 'b2').blockFolders?.[0].blockIds, ['b1']);
  assert.deepEqual({ ...renamed, ...removeFolder(renamed, 'a') }, { ...state, blockFolders: [] });
});
test('desktop batch keeps local training, folders, paired sources and ignores repeated sheets', () => {
  const active = { ...block(25), grant: 'local', live: true };
  const local = block(1);
  local.source.link = '';
  const baseline = {
    ...empty(),
    blocks: [active, local],
    source: active.source,
    blockFolders: [{ id: 'one', name: 'Aktuelni', blockIds: [active.id] }],
  };
  const payload = {
    id: '11111111-2222-3333-4444-555555555555',
    version: 1,
    blocks: Array.from({ length: 25 }, (_, i) => ({ ...block(i + 1), grant: 'forbidden', live: true })),
  };
  const batch = readBlockBatch(JSON.stringify(payload));
  let seq = 0;
  const id = () => String(++seq);
  const after = { ...baseline, ...receiveBlocks(baseline, batch, id) };
  assert.equal(after.blocks.length, 26);
  assert.equal(after.blocks[0], active);
  assert.equal(after.blocks[1], local);
  assert.equal(after.source, active.source);
  assert.equal(after.blockFolders, baseline.blockFolders);
  assert.equal(after.blocks.filter((b) => b.live || b.grant).length, 1);
  assert.equal(after.blocks.find((b) => b.source.link === link(1))?.source.name, 'Blok 1 · Google Sheets');
  assert.deepEqual({ ...after, ...receiveBlocks(after, batch, id) }, after);
  const fresh = receiveBlocks(empty(), batch, id);
  assert.equal(fresh.blocks?.length, 25);
  assert.equal(fresh.source?.name, 'Blok 25');
  assert.throws(() => readBlockBatch(JSON.stringify({ ...payload, blocks: payload.blocks.slice(1) })));
  assert.throws(() => readBlockBatch(JSON.stringify({ ...payload, blocks: [block(1), block(1)] })));
  assert.throws(() => readBlockBatch(JSON.stringify({ ...payload, blocks: [{ ...block(1), weeks: [] }] })));
});
