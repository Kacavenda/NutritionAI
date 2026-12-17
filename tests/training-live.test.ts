import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';
import { clientTemplate, dayWithHiddenRows, workbook } from './blockFixture';
import { importPlan, NoVisibleRows } from '../src/training/importPlan';
import { asMove, blockMoves, stepFields, stepLabel } from '../src/training/blocks';
import { applyRead, origin, onDay, prepareWrite, finishWorkout, syncWorkout } from '../src/training/live';
import { prepareReset, restartWorkout, verifiedReset } from '../src/training/reset';
import {
  freshTraining,
  startWorkout,
  skipSet,
  recordSet,
  coveredSets,
  planIndex,
  type Block,
} from '../src/training/model';

test('training service explicitly requests only Google Sheets access and never auto-detects Drive access', () => {
  const manifest = JSON.parse(readFileSync('scripts/training-appsscript.json', 'utf8'));
  assert.deepEqual(manifest.oauthScopes, ['https://www.googleapis.com/auth/spreadsheets']);
  assert.deepEqual(manifest.dependencies.enabledAdvancedServices, [
    { userSymbol: 'Sheets', version: 'v4', serviceId: 'sheets' },
  ]);
});

function fixture(day = 0) {
  const data = freshTraining(false, '2026-10-14');
  const block: Block = {
    id: 'b',
    source: {
      name: 'Test',
      blockId: 'b',
      link: 'https://docs.google.com/spreadsheets/d/examplefileid123456789/edit',
      provider: 'Google Sheets',
    },
    live: true,
    grant: 'local',
    readAt: 1,
    weeks: importPlan(clientTemplate()),
  };
  const week = block.weeks[0];
  const workout = startWorkout('w', '2026-10-14', week.days[day].map(asMove), block.source);
  workout.origin = origin(block, week, day);
  workout.moves[0].sets.push({ kg: 150, reps: 5, rpe: 7 });
  data.blocks = [block];
  data.source = block.source;
  data.active = workout;
  return { data, block, week, workout };
}
test('only visible rows with exact numbering, comments, separate day notes and client fields survive', () => {
  const { week, block, workout } = fixture();
  assert.deepEqual(
    week.days[0].map((x) => x.name),
    ['Romanian Deadlift'],
  );
  assert.equal(week.days[0][0].results.length, 0);
  assert.equal(week.days[0][0].steps[1].row, 6);
  assert.equal(week.days[0][0].note, 'Lako');
  assert.equal(week.info?.[0].notes, 'Pauza 2 min');
  assert.equal(week.info?.[2].feedback, 'Dan 2 prošao dobro');
  assert.equal(week.info?.[2].feedbackRow, 13);
  assert.ok(onDay(workout, block, week, 0));
  assert.ok(!onDay(workout, block, week, 2));
});
test('fresh training rows update current targets without replacing personal sets or allowing stale responses', () => {
  const { data, block, workout } = fixture();
  const fresh = importPlan(clientTemplate('165'));
  const updated = applyRead(data, block, fresh, 3)!;
  assert.equal(updated.active?.moves[0].steps?.[0].load, '165');
  assert.equal(updated.active?.moves[0].sets[0].kg, 150);
  assert.equal(applyRead({ ...data, ...updated }, block, fresh, 4), undefined);
  assert.throws(
    () =>
      prepareWrite(
        {
          ...data,
          blocks: [
            { ...block, source: { ...block.source, link: block.source.link.replace('example', 'other') } },
          ],
        },
        workout,
        'set',
      ),
    /uključen/,
  );
});
test('incompatible sets sharing a single sheet row never overwrite one another', () => {
  const { data, workout } = fixture(2);
  workout.moves[0].sets.push({ kg: 120, reps: 5, rpe: 8 });
  assert.throws(() => prepareWrite(data, workout, 'set', 1), /različitih/);
});

type Cell = {
  formattedValue?: string;
  userEnteredValue?: { formulaValue?: string; numberValue?: number; stringValue?: string };
  effectiveFormat?: { numberFormat: { type: string } };
  dataValidation?: object;
};
function grid() {
  const rowData = Array.from({ length: 7 }, () => ({ values: Array.from({ length: 59 }, (): Cell => ({})) }));
  const cell = (r: number, c: number) => rowData[r - 3].values[c - 1];
  function row(r: number, contents: Record<number, string>) {
    for (const [c, value] of Object.entries(contents)) cell(r, +c).formattedValue = value;
  }
  row(3, { 5: 'TRENER', 44: 'KLIJENT' });
  row(4, {
    5: 'EXERCISE',
    16: 'REP / LOAD RANGE',
    20: 'S',
    23: 'R',
    25: 'LOAD',
    28: 'RPE',
    44: 'S',
    47: 'R',
    49: 'LOAD',
    51: 'RPE',
    53: 'FEEDBACK',
  });
  row(5, { 5: 'Romanian Deadlift', 16: '140-150', 20: '1', 23: '5', 25: '150', 44: '1' });
  cell(5, 25).userEnteredValue = { numberValue: 150 };
  row(9, { 5: 'NOTES:', 44: 'FEEDBACK CELOKUPNOG TRENINGA:' });
  const merge = (row: number, col: number, end: number) => ({
    startRowIndex: row - 1,
    endRowIndex: row,
    startColumnIndex: col - 1,
    endColumnIndex: end,
  });
  const sheet = {
    properties: { title: 'Week 1', sheetId: 123 },
    merges: [
      merge(3, 44, 59),
      merge(3, 5, 43),
      merge(4, 25, 27),
      merge(5, 25, 27),
      merge(4, 16, 19),
      merge(5, 16, 19),
      ...[44, 47, 49, 51].map((c) => merge(5, c, c + 1)),
      merge(5, 53, 59),
      merge(9, 50, 59),
    ],
    data: [{ rowData, startRow: 2, rowMetadata: Array.from({ length: 7 }, () => ({ hiddenByUser: false })) }],
  };
  return { sheet, cell };
}
function service() {
  const { cell, sheet } = grid();
  const writes: number[][] = [];
  const props = new Map([
    ['device', 'valid'],
    ['allow.examplefileid123456789', 'local'],
  ]);
  let reads = 0;
  let sequence = 0;
  const api = runInNewContext(
    readFileSync('scripts/training-service.gs', 'utf8') + '\n;({doPost,upariTelefon,opozoviTelefon})',
    {
      ContentService: {
        MimeType: { JSON: 'json' },
        createTextOutput: (s: string) => ({ setMimeType: () => JSON.parse(s) }),
      },
      LockService: {
        getScriptLock: () => ({ tryLock: () => true, hasLock: () => true, releaseLock: () => {} }),
      },
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: (k: string) => props.get(k),
          setProperty: (k: string, v: string) => props.set(k, v),
          setProperties: (changes: Record<string, string>) => {
            for (const [key, val] of Object.entries(changes)) props.set(key, val);
          },
          deleteProperty: (k: string) => props.delete(k),
          deleteAllProperties: () => props.clear(),
        }),
      },
      Utilities: {
        getUuid: () => (++sequence).toString(16).padStart(8, '0') + '-0000-4000-8000-000000000000',
        base64EncodeWebSafe: (s: string) => s,
        computeDigest: (_: unknown, s: string) => (s === 'a'.repeat(72) ? 'valid' : 'hash:' + s),
        Charset: {},
        DigestAlgorithm: {},
      },
      Sheets: {
        Spreadsheets: {
          get: (id: string) => {
            reads++;
            return { spreadsheetId: id, sheets: [structuredClone(sheet)] };
          },
          batchUpdate: ({
            requests,
          }: {
            requests: {
              updateCells: {
                fields: string;
                range: {
                  startRowIndex: number;
                  startColumnIndex: number;
                  endRowIndex: number;
                  endColumnIndex: number;
                };
                rows: {
                  values: {
                    userEnteredValue: Cell['userEnteredValue'];
                    userEnteredFormat?: Cell['effectiveFormat'];
                  }[];
                }[];
              };
            }[];
          }) => {
            for (const { updateCells: u } of requests) {
              const row = u.range.startRowIndex + 1,
                col = u.range.startColumnIndex + 1;
              assert.equal(u.range.endRowIndex, row);
              assert.equal(u.range.endColumnIndex, col);
              const next = u.rows[0].values[0];
              if (next.userEnteredFormat) {
                assert.equal(col, 51);
                assert.equal(u.fields, 'userEnteredValue,userEnteredFormat.numberFormat');
                cell(row, col).effectiveFormat = next.userEnteredFormat;
              } else assert.equal(u.fields, 'userEnteredValue');
              cell(row, col).userEnteredValue = next.userEnteredValue;
              writes.push([row, col]);
              cell(row, col).formattedValue = String(
                Object.values(u.rows[0].values[0].userEnteredValue ?? {})[0] ?? '',
              );
            }
          },
        },
      },
    },
  );
  function run(overrides: object = {}) {
    const { data, workout } = fixture();
    const d = {
      ...prepareWrite(data, workout, 'set').body,
      action: 'write',
      id: 'examplefileid123456789',
      grant: 'local',
      token: 'a'.repeat(72),
      ...overrides,
    };
    const contents = JSON.stringify(d);
    return api.doPost({ postData: { contents, length: contents.length } });
  }
  return { cell, sheet, run, writes, reads: () => reads, api, props };
}
test('a confirmed set mirrors only kg to the same LOAD, with safe retry and numeric RPE', () => {
  const s = service();
  Object.assign(s.cell(5, 25), { formattedValue: '', userEnteredValue: undefined });
  s.cell(5, 51).effectiveFormat = { numberFormat: { type: 'DATE' } };
  const payload = {
    load: '',
    mirrorLoad: true,
    loadRange: '140-150',
    result: { count: 1, kg: 147.5, reps: 5, rpe: 6.5 },
  };
  const r = s.run(payload);
  assert.equal(r.loadStatus, 'confirmed');
  assert.deepEqual(s.writes, [
    [5, 47],
    [5, 49],
    [5, 51],
    [5, 25],
  ]);
  for (const col of [25, 49]) assert.equal(s.cell(5, col).userEnteredValue?.numberValue, 147.5);
  assert.equal(s.cell(5, 51).userEnteredValue?.numberValue, 6.5);
  assert.equal(s.cell(5, 51).effectiveFormat?.numberFormat?.type, undefined);
  assert.ok(s.run(payload).ok);
  assert.equal(s.writes.length, 4);
  assert.ok(
    s.run({ load: '147,5', before: [1, 5, 147.5, 6.5], result: { count: 1, kg: 150, reps: 5, rpe: 6.5 } }).ok,
  );
  assert.deepEqual(s.writes.slice(4), [[5, 49]]);
  assert.equal(s.cell(5, 25).userEnteredValue?.numberValue, 147.5);
});
test('formulas, legacy clients and comments never write into coach LOAD', () => {
  const s = service();
  s.cell(5, 25).userEnteredValue = { formulaValue: '=150' };
  const result = { count: 1, kg: 145, reps: 5, rpe: 6 };
  assert.equal(s.run({ result, mirrorLoad: true, loadRange: '140-150' }).loadStatus, 'preserved');
  assert.equal(s.cell(5, 25).userEnteredValue?.formulaValue, '=150');
  assert.equal(s.cell(5, 49).userEnteredValue?.numberValue, 145);
  assert.ok(s.writes.every(([, col]) => col >= 44));
  const legacy = service();
  assert.ok(legacy.run({ result, mirrorLoad: undefined }).ok);
  assert.ok(legacy.writes.every(([, col]) => col >= 44));
  const comment = service();
  assert.ok(comment.run({ kind: 'exercise', text: 'Proba', before: [''], result }).ok);
  assert.deepEqual(comment.writes, [[5, 53]]);
  const { data, workout } = fixture();
  workout.moves[0].note = 'Novi komentar';
  assert.throws(() => prepareWrite(data, workout, 'exercise'), /poslednju/);
  workout.moves[0].sets.push({ kg: 125, reps: 7, rpe: 8 });
  workout.sent = { 'exercise-5': ['Lako'] };
  assert.equal(prepareWrite(data, workout, 'exercise').body.mirrorLoad, undefined);
});
test('missing coach merges, hidden columns, text, validation and changed targets stop the whole batch', () => {
  for (const alter of [
    (s: ReturnType<typeof service>) => s.sheet.merges.splice(1, 1),
    (s: ReturnType<typeof service>) => s.sheet.merges.splice(2, 1),
    (s: ReturnType<typeof service>) => s.sheet.merges.splice(3, 1),
    (s: ReturnType<typeof service>) =>
      Object.assign(s.sheet.data[0], { columnMetadata: { 24: { hiddenByUser: true } } }),
    (s: ReturnType<typeof service>) => (s.cell(5, 25).dataValidation = {}),
    (s: ReturnType<typeof service>) => (s.cell(5, 25).userEnteredValue = { stringValue: '150' }),
    (s: ReturnType<typeof service>) => (s.cell(5, 25).userEnteredValue = { numberValue: 155 }),
  ]) {
    const s = service();
    Object.assign(s.cell(5, 25), { formattedValue: '', userEnteredValue: undefined });
    alter(s);
    assert.equal(
      s.run({
        load: '',
        mirrorLoad: true,
        loadRange: '140-150',
        result: { count: 1, kg: 145, reps: 5, rpe: 6 },
      }).ok,
      false,
    );
    assert.deepEqual(s.writes, []);
  }
});
test('unchanged load needs only client writes, verifies by rereading, safe retry and string feedback', () => {
  const s = service();
  assert.equal(s.run().ok, true);
  assert.equal(s.reads(), 2);
  assert.deepEqual(s.writes, [
    [5, 47],
    [5, 49],
    [5, 51],
  ]);
  assert.equal(s.run().ok, true);
  assert.equal(s.writes.length, 3);
  assert.equal(s.run({ kind: 'exercise', text: 'Proba', before: [''] }).ok, true);
  assert.equal(s.run({ kind: 'day', row: 9, text: 'Komentar', before: [''] }).ok, true);
  assert.deepEqual(s.writes.slice(-2), [
    [5, 53],
    [9, 50],
  ]);
  assert.equal(s.cell(5, 25).formattedValue, '150');
});
test('Apps Script fails closed for hidden row, formula, conflict, wrong file, changed headers or missing permission', () => {
  for (const mutate of [
    (s: ReturnType<typeof service>) => (s.sheet.data[0].rowMetadata[2].hiddenByUser = true),
    (s: ReturnType<typeof service>) => (s.cell(5, 49).userEnteredValue = { formulaValue: '=1' }),
    (s: ReturnType<typeof service>) => (s.cell(5, 49).formattedValue = '155'),
    (s: ReturnType<typeof service>) => (s.cell(5, 25).userEnteredValue = { numberValue: 155 }),
    (s: ReturnType<typeof service>) => (s.cell(3, 44).formattedValue = 'TRENER'),
    (s: ReturnType<typeof service>) => (s.cell(5, 47).dataValidation = {}),
    (s: ReturnType<typeof service>) => s.sheet.merges.splice(0, 1),
  ]) {
    const s = service();
    mutate(s);
    assert.equal(s.run().ok, false);
    assert.equal(s.writes.length, 0);
  }
  for (const patch of [
    { token: 'x'.repeat(72) },
    { grant: 'other' },
    { id: 'anotherexamplefileid123' },
    { sheet: 'Week 2' },
    { exercise: 'Wrong' },
    { kind: 'plan' },
    { row: 3 },
  ]) {
    const s = service();
    assert.equal(s.run(patch).ok, false);
    assert.equal(s.writes.length, 0);
  }
});
test('pairing expires, works once, unlinks the previous phone and revokes all grants', () => {
  const s = service();
  s.api.upariTelefon();
  const pair = { action: 'pair', code: '0000000100004000' };
  assert.equal(s.run({ ...pair, code: 'abababababababab' }).code, 'auth');
  s.props.set('expires', String(Date.now() - 1));
  assert.equal(s.run(pair).code, 'auth');
  s.api.upariTelefon();
  const fresh = { ...pair, code: '0000000200004000' };
  const { token } = s.run(fresh);
  assert.equal(token.length, 72);
  assert.equal(s.run(fresh).code, 'auth');
  assert.equal(s.run({ token: undefined }).code, 'auth');
  assert.equal(s.run().code, 'auth');
  assert.equal(s.run({ token }).code, 'disabled');
  assert.equal(s.reads(), 0);
  const { grant } = s.run({ action: 'enable', token });
  assert.ok(grant);
  assert.equal(s.run({ token, grant, id: 'anotherexamplefileid123' }).code, 'disabled');
  assert.equal(s.run({ action: 'disable', token }).ok, true);
  assert.equal(s.run({ token, grant }).code, 'disabled');
  s.api.opozoviTelefon();
  assert.equal(s.run({ action: 'enable', token }).code, 'auth');
  assert.equal(s.reads(), 1);
  assert.equal(s.writes.length, 0);
});
test('only visible rows contribute, including true and zero-height variants, without filtering names', () => {
  const data = unzipSync(dayWithHiddenRows());
  const key = 'xl/worksheets/sheet1.xml';
  data[key] = strToU8(
    strFromU8(data[key])
      .replace('r="60" hidden="1"', 'r="60" hidden="true"')
      .replace('r="61" hidden="1"', 'r="61" ht="0.00"'),
  );
  const [week] = importPlan(zipSync(data));
  assert.deepEqual(
    week.days[3].map((m) => m.name),
    ['Paused Deadlift', 'Romanian Deadlift', 'Hip Thrust'],
  );
  assert.deepEqual(
    week.days[3].flatMap((m) => m.steps.map((s) => s.row)),
    [55, 56, 57, 58, 59, 63, 64],
  );
  const [partial] = importPlan(dayWithHiddenRows([56, 60, 61, 62]));
  assert.deepEqual(
    partial.days[3][0].steps.map((step) => step.row),
    [55, 57],
  );
  const [changed] = importPlan(dayWithHiddenRows([63, 64]));
  assert.deepEqual(
    changed.days[3].map((m) => m.name),
    ['Paused Deadlift', 'Romanian Deadlift', '3ct Bench Press'],
  );
  assert.throws(() => importPlan(dayWithHiddenRows([55, 56, 57, 58, 59, 60, 61, 62, 63, 64])), NoVisibleRows);
  const [gap] = importPlan(
    workbook({
      name: 'Week 1',
      hiddenRows: [3],
      rows: [
        ['Dan', 'Vežba', 'S', 'R', 'LOAD'],
        ['Četvrtak', 'Squat', '1', '5', '70'],
        ['Četvrtak', 'Hidden', '1', '5', '100'],
        [],
        ['', '', '1', '3', '90'],
        ['Četvrtak', 'Deadlift', '1', '4', '140'],
      ],
    }),
  );
  assert.deepEqual(
    gap.days[3].flatMap((m) => m.steps.map((s) => s.row)),
    [2, 6],
  );
});
test('refresh hides exercises from an active session without moving results or losing notes and local sets', () => {
  const { block, data } = fixture();
  block.weeks = importPlan(dayWithHiddenRows([]));
  const week = block.weeks[0];
  const workout = startWorkout('w', '2026-10-15', week.days[3].map(asMove), block.source);
  workout.origin = origin(block, week, 3);
  workout.active = 3;
  workout.moves[2].sets.push({ kg: 65, reps: 3, rpe: 8 });
  workout.moves[2].note = 'Sačuvaj';
  workout.moves[3].sets.push({ kg: 70, reps: 8, rpe: 7 });
  data.active = workout;
  const patch = applyRead(data, block, importPlan(dayWithHiddenRows()), 2)!;
  const updated = patch.active!;
  assert.deepEqual(
    updated.moves.map((m) => m.name),
    ['Paused Deadlift', 'Romanian Deadlift', 'Hip Thrust'],
  );
  assert.equal(updated.moves[updated.active].sets[0].kg, 70);
  assert.equal(updated.unlisted?.[0].note, 'Sačuvaj');
  assert.equal(updated.unlisted?.[0].steps, undefined);
  const restored = syncWorkout(updated, patch.blocks![0]);
  assert.equal(restored.unlisted?.length, 1);
  assert.equal(finishWorkout(restored, 30).moves.at(-1)?.sets[0].kg, 65);
  const empty = syncWorkout(updated, { ...block, weeks: [{ ...week, days: {} }] });
  assert.equal(empty.moves.length, 0);
  assert.equal(finishWorkout(empty, 31).moves.length, 2);
  delete week.visibleRowsOnly;
  assert.deepEqual(blockMoves(block), []);
  assert.throws(() => prepareWrite(data, workout, 'set'), /uključen/);
});
test('a question mark seeds the sheet once, then the actual weight can differ from the calculated set', () => {
  const { data, block, workout } = fixture();
  block.weeks = importPlan(clientTemplate('', '', '', '?'));
  const ex = block.weeks[0].days[0][0];
  ex.steps[1].load = '0';
  ex.steps[1].awaitingLoad = true;
  workout.moves = [asMove(ex)];
  const move = workout.moves[0];
  assert.equal(stepFields(move, 0)[0], '');
  assert.equal(stepFields(move, 1)[0], '');
  assert.doesNotMatch(stepLabel(ex.steps[1]), /0 kg/);
  move.sets.push({ kg: 200, reps: 5, rpe: 6.5 });
  const first = prepareWrite(data, workout, 'set');
  assert.equal(first.body.mirrorLoad, true);
  const s = service();
  s.cell(5, 16).formattedValue = '?';
  Object.assign(s.cell(5, 25), { formattedValue: '', userEnteredValue: undefined });
  assert.equal(s.run(first.body).loadStatus, 'confirmed');
  assert.equal(s.cell(5, 25).userEnteredValue?.numberValue, 200);
  assert.equal(s.cell(5, 49).userEnteredValue?.numberValue, 200);
  workout.sent = { [first.key]: first.after };
  const weeks = importPlan(clientTemplate('200', '', '', '?'));
  weeks[0].days[0][0].steps[1].load = '165';
  Object.assign(data, applyRead(data, block, weeks, 3));
  const active = data.active!;
  assert.equal(stepFields(active.moves[0], 1)[0], '165');
  active.moves[0].sets.push({ kg: 160, reps: 7, rpe: 7.5 });
  const second = prepareWrite(data, active, 'set', 1);
  assert.equal(second.body.row, 6);
  assert.equal(second.body.result?.kg, 160);
  assert.equal(second.body.load, '165');
  assert.equal(second.body.mirrorLoad, undefined);
  assert.equal(prepareWrite(data, active, 'set', 0).body.mirrorLoad, undefined);
});
test('rep ranges, ordinary sets and missing ranges can seed empty LOAD but never replace a prescription', () => {
  for (const [range, reps, kg] of [
    ['6-9', '6–9', ''],
    ['5', '5', ''],
    ['', '5', ''],
    ['?', '5', '150'],
    ['140-150', '5', '150'],
  ]) {
    const s = service();
    s.cell(5, 16).formattedValue = range;
    s.cell(5, 23).formattedValue = reps;
    if (!kg) Object.assign(s.cell(5, 25), { formattedValue: '', userEnteredValue: undefined });
    const resp = s.run({
      loadRange: range,
      reps,
      load: kg,
      mirrorLoad: true,
      result: { kg: 160, count: 1, reps: 6, rpe: 6 },
    });
    assert.equal(resp.loadStatus, kg ? 'preserved' : 'confirmed');
    assert.ok(s.writes.every(([, c]) => c >= 44 || (!kg && c === 25)));
    assert.equal(s.cell(5, 25).userEnteredValue?.numberValue, kg ? 150 : 160);
    assert.equal(s.cell(5, 49).userEnteredValue?.numberValue, 160);
  }
});
function resetFixture(mirrored = true) {
  const { data, workout } = fixture();
  const s = service();
  const set = prepareWrite(data, workout, 'set');
  if (mirrored) Object.assign(s.cell(5, 25), { formattedValue: '', userEnteredValue: undefined });
  const result = s.run({
    ...set.body,
    ...(mirrored ? { load: '', mirrorLoad: true, loadRange: '140-150' } : {}),
  });
  assert.ok(result.ok);
  workout.sent = { 'set-5': set.after };
  const body = () => ({ ...prepareReset(data, workout)!.body, action: 'reset' });
  s.writes.length = 0;
  return { s, data, workout, body };
}
test('confirmed reset clears matching results, exercise and day feedback, and only a server-proven opening weight', () => {
  const { s, data, workout, body } = resetFixture();
  assert.ok(s.run({ kind: 'exercise', text: 'Super', before: [''] }).ok);
  assert.ok(s.run({ kind: 'day', row: 9, text: 'Sve dobro', before: [''] }).ok);
  workout.sent = { ...workout.sent, 'exercise-5': ['Super'], 'day-9': ['Sve dobro'] };
  s.cell(6, 25).userEnteredValue = { formulaValue: '=ROUND(Y5*0.8)' };
  s.cell(6, 49).userEnteredValue = { numberValue: 99 };
  s.writes.length = 0;
  assert.equal(s.run(body()).ok, true);
  assert.deepEqual(s.writes, [
    [5, 47],
    [5, 49],
    [5, 51],
    [5, 25],
    [5, 53],
    [9, 50],
  ]);
  assert.equal(s.cell(5, 44).formattedValue, '1');
  assert.equal(s.cell(6, 25).userEnteredValue?.formulaValue, '=ROUND(Y5*0.8)');
  assert.equal(s.cell(6, 49).userEnteredValue?.numberValue, 99);
  assert.ok(s.run(body()).ok);
  assert.equal(s.writes.length, 6);
  const clean = importPlan(clientTemplate('', '', 'Pauza 2 min', '140-150', ''));
  assert.equal(verifiedReset(clean, workout, body(), [5]), true);
  assert.equal(verifiedReset(data.blocks[0].weeks, workout, body(), [5]), false);
  const next = restartWorkout(data, workout, 'after', 1234, clean).active!;
  assert.equal(next.id, 'after');
  assert.equal(next.active, 0);
  assert.equal(next.started, 1234);
  assert.equal(next.sent, undefined);
  assert.equal(next.moves[0].sets.length, 0);
  assert.equal(next.moves[0].steps?.[0].load, undefined);
  assert.equal(next.moves[0].note, '');
  assert.equal(next.note, '');
  assert.deepEqual(next.origin, workout.origin);
});
test('reset preserves unproven, changed or calculated loads even if identical to a client entry', () => {
  for (const scenario of ['legacy', 'different', 'formula', 'other-session', 'range-change']) {
    const { s, body } = resetFixture(scenario !== 'legacy');
    if (scenario === 'different') s.cell(5, 25).userEnteredValue = { numberValue: 145 };
    if (scenario === 'formula') s.cell(5, 25).userEnteredValue = { formulaValue: '=150' };
    if (scenario === 'range-change') s.cell(5, 16).formattedValue = '5';
    const d = body();
    if (scenario === 'other-session') d.workout = 'other';
    assert.ok(s.run(d).ok);
    assert.ok(s.writes.every(([, c]) => c >= 44));
  }
});
test('reset preflights every target, checks credentials and refuses stale, hidden or mismatched batches', () => {
  for (const change of [
    { confirmReset: false },
    { token: 'bad' },
    { grant: 'bad' },
    { id: 'otherExampleDocument1234' },
    { header: 8 },
    { sheet: 'Week 2' },
    { workout: '' },
    { entries: [] },
  ]) {
    const { s, body } = resetFixture();
    assert.equal(s.run({ ...body(), ...change }).ok, false);
    assert.equal(s.writes.length, 0);
  }
  for (const change of ['comment', 'value', 'hidden', 'formula', 'row', 'validation', 'duplicate', 'merge']) {
    const { s, body } = resetFixture();
    const d = body();
    if (change === 'comment') {
      s.cell(5, 53).userEnteredValue = { stringValue: 'Changed' };
      d.entries.push({ ...d.entries[0], kind: 'exercise', values: ['Previous'] });
    }
    if (change === 'value') s.cell(5, 49).userEnteredValue = { numberValue: 160 };
    if (change === 'hidden') s.sheet.data[0].rowMetadata[2].hiddenByUser = true;
    if (change === 'formula') s.cell(5, 49).userEnteredValue = { formulaValue: '=150' };
    if (change === 'row') d.entries[0].exercise = 'Wrong';
    if (change === 'validation') s.cell(5, 51).dataValidation = {};
    if (change === 'duplicate') d.entries.push(d.entries[0]);
    if (change === 'merge') s.sheet.merges.splice(0, 1);
    assert.equal(s.run(d).ok, false, change);
    assert.equal(s.writes.length, 0);
  }
});
test('reset removes no unrelated workouts and refuses a newer session on the same cells', () => {
  const { workout, data } = resetFixture();
  const newer = { ...workout, started: workout.started + 1, id: 'other' };
  data.history = [workout];
  data.active = newer;
  assert.throws(() => prepareReset(data, workout), /Noviji/);
  data.active = { ...newer, origin: undefined };
  const patch = restartWorkout(data, workout, 'new-id', workout.started + 10, data.blocks[0].weeks);
  assert.equal(patch.held?.[0].id, 'other');
  assert.equal(patch.history?.length, 0);
  assert.equal(patch.active?.id, 'new-id');
  data.blocks[0].live = false;
  assert.throws(() => prepareReset(data, workout), /uključi/);
});

test('3 × 6 counts only completed sets in a shared row, including skipped first or last slots', () => {
  for (const skipped of [[0], [1], [2], [0, 1], [1, 2], [0, 1, 2]]) {
    const { data, workout, week } = fixture();
    const src = week.days[0][0];
    src.steps = [
      {
        ...src.steps[0],
        count: 3,
        reps: '6',
        range: '6',
        load: undefined,
        feedback: undefined,
        client: { count: '3' },
      },
    ];
    src.name = 'Competition Squat';
    const s = service();
    s.cell(5, 5).formattedValue = src.name;
    s.cell(5, 16).formattedValue = '6';
    s.cell(5, 20).formattedValue = '3';
    s.cell(5, 23).formattedValue = '6';
    s.cell(5, 44).formattedValue = '3';
    s.cell(5, 44).userEnteredValue = { numberValue: 3 };
    Object.assign(s.cell(5, 25), { formattedValue: '', userEnteredValue: undefined });
    workout.moves = [asMove(src)];
    for (let i = 0; i < 3; i++) {
      if (skipped.includes(i)) {
        workout.moves[0] = skipSet(workout.moves[0]);
        continue;
      }
      const { move, index } = recordSet(workout.moves[0], i, { kg: 160, reps: 6, rpe: 7 });
      workout.moves[0] = move;
      const write = prepareWrite(data, workout, 'set', index);
      assert.equal(write.body.result?.count, index + 1);
      assert.ok(s.run(write.body).ok);
      workout.sent = { [write.key]: write.after };
      src.steps[0].load = '160';
    }
    assert.equal(coveredSets(workout.moves[0]), 3);
    assert.equal(workout.moves[0].sets.length, 3 - skipped.length);
    if (skipped.length === 3) {
      assert.deepEqual(s.writes, []);
      assert.throws(() => prepareWrite(data, workout, 'set'), /Nema potvrđene/);
    } else {
      assert.equal(s.cell(5, 44).formattedValue, String(3 - skipped.length));
      assert.equal(s.cell(5, 47).formattedValue, '6');
      assert.equal(s.cell(5, 49).formattedValue, '160');
      assert.equal(s.writes.filter(([, c]) => c === 25).length, 1);
      const reset = prepareReset(data, workout)!;
      assert.ok(s.run({ ...reset.body, action: 'reset' }).ok);
      assert.equal(s.cell(5, 44).formattedValue, '3');
      assert.equal(s.cell(5, 25).formattedValue, '');
    }
    workout.moves[0].note = 'Gotovo';
    assert.equal(prepareWrite(data, workout, 'exercise').body.text, 'Gotovo');
  }
});

test('skip a separate row, refresh, fill a later accessory LOAD and reset only that exact row', () => {
  const { data, workout, block, week } = fixture();
  const src = week.days[0][0];
  src.name = 'Chest Supported Row';
  src.steps[1] = { ...src.steps[1], range: '10-12', reps: '10-12', load: undefined };
  workout.moves = [skipSet(asMove(src))];
  const restored = syncWorkout(JSON.parse(JSON.stringify(workout)), block);
  assert.equal(coveredSets(restored.moves[0]), 1);
  assert.equal(planIndex(restored.moves[0], 0), 1);
  const set = recordSet(restored.moves[0], 1, { kg: 72.5, reps: 11, rpe: 8 });
  workout.moves = [set.move];
  const write = prepareWrite(data, workout, 'set', set.index);
  assert.equal(write.body.row, 6);
  assert.equal(write.body.mirrorLoad, true);
  const s = service();
  s.cell(5, 5).formattedValue = src.name;
  for (const [c, v] of [
    [16, '10-12'],
    [20, '1'],
    [23, '10-12'],
    [44, '1'],
  ] as const)
    s.cell(6, c).formattedValue = v;
  s.sheet.merges.push(
    ...s.sheet.merges
      .filter((m) => m.startRowIndex === 4)
      .map((m) => ({ ...m, startRowIndex: 5, endRowIndex: 6 })),
  );
  assert.equal(s.run(write.body).loadStatus, 'confirmed');
  assert.equal(s.cell(6, 25).formattedValue, '72.5');
  assert.equal(s.cell(6, 49).formattedValue, '72.5');
  assert.ok(s.writes.every(([r]) => r === 6));
  workout.sent = { [write.key]: write.after };
  const backfill = recordSet(set.move, 0, { kg: 140, reps: 5, rpe: 7 });
  assert.deepEqual(
    backfill.move.sets.map((s) => s.kg),
    [140, 72.5],
  );
  assert.equal(prepareWrite(data, { ...workout, moves: [backfill.move] }, 'set', backfill.index).body.row, 5);
  const reset = prepareReset(data, workout)!;
  const answer = s.run({ ...reset.body, action: 'reset' });
  assert.ok(answer.ok);
  assert.equal(answer.loads[0], 6);
  assert.ok(s.writes.every(([r]) => r === 6));
  assert.equal(s.cell(6, 25).formattedValue, '');
  assert.equal(s.cell(5, 25).formattedValue, '150');
  assert.equal(restartWorkout(data, workout, 'fresh', 0).active?.moves[0].skipped, undefined);
});

test('an empty looking LOAD with a formula still receives only client data', () => {
  const s = service();
  Object.assign(s.cell(5, 25), {
    formattedValue: '',
    userEnteredValue: { formulaValue: '=IF(FALSE,100,"")' },
  });
  const response = s.run({ load: '', mirrorLoad: true, loadRange: '140-150' });
  assert.equal(response.loadStatus, 'preserved');
  assert.ok(s.writes.every(([, c]) => c >= 44));
  assert.equal(s.cell(5, 49).formattedValue, '150');
});
