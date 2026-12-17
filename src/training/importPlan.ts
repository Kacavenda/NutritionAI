import { loadChoice } from './blocks';
import { fold } from '../catalog/foods';
import { parseSet, type BlockWeek, type PlannedMove, type Prescription } from './model';
import { ImportError, readWorkbook, type Sheet } from './workbook';

const clean = (s?: string) => fold(s ?? '').replace(/\s+/g, ' ');
const weekdays = [
  /^(pon(ed(eljak|jeljak))?|monday|mon)$/,
  /^(uto(rak)?|tue(sday)?)$/,
  /^(sre(da)?|srijeda|wed(nesday)?)$/,
  /^(cet(vrtak)?|thu(rsday)?)$/,
  /^(pet(ak)?|fri(day)?)$/,
  /^(sub(ota)?|sat(urday)?)$/,
  /^(ned(elja)?|nedjelja|sun(day)?)$/,
];
const dayIndex = (s?: string) => weekdays.findIndex((re) => re.test(clean(s).replace(/\.$/, '')));
const slot = (s?: string) => clean(s).match(/^(?:dan|day|trening)\s*#?\s*([1-7])\b/)?.[1];
const weekNumber = (s: string) =>
  clean(s).match(/^(?:week|nedelja|nedjelja|tjedan|sedmica|w)\s*#?\s*(\d+)\b/)?.[1];
const integer = (s: string | undefined) => (s && /^\d{1,2}$/.test(s) ? Number(s) : 0);
const pick = (v?: string) => (v && !/^[-–—?]$/.test(v) ? v.slice(0, 60) : undefined);
const columns = (row: string[]) => {
  const header = row.map(clean);
  const find = (re: RegExp, start = 0) => header.findIndex((v, i) => i >= start && re.test(v ?? ''));
  const exercise = find(/^(exercise(s)?|vezba|vjezba|naziv vezbe)$/);
  if (exercise < 0) return;
  const sets = /^(s|sets?|serij[ae]|br\.? serija)$/;
  const reps = /^(r|reps?|pon\.?|ponavljanja|repetitions)$/;
  const kg = /^(load|kg|tezina|kilaza|opterecenje)( ?\(?kg\)?)?$/;
  const rangeKg = /^(load range|weight range|raspon (?:kg|kilaze|tezine|opterecenja))(?:\s*\(?kg\)?)?$/;
  const s = find(sets);
  const r = find(reps);
  const combined = find(/^(s|sets?|serije)\s*[x×]\s*(r|reps?|ponavljanja)$/);
  if ((s < 0 || r < 0) && combined < 0) return;
  const client = combined >= 0 ? find(sets, combined + 1) : find(sets, s + 1);
  const plan = (re: RegExp) => {
    const i = find(re);
    return client >= 0 && i >= client ? -1 : i;
  };
  return {
    exercise,
    s,
    r,
    combined,
    load: plan(kg),
    effort: plan(/^rpe$/),
    tempo: plan(/^tempo$/),
    video: plan(/^(video|snimak)$/),
    previous: plan(/^(last week|prosla nedelja|prosli tjedan|prethodna nedelja)$/),
    feedback: client < 0 ? -1 : find(/^(feedback|komentar|beleska)$/, client),
    range: plan(rangeKg) >= 0 ? plan(rangeKg) : plan(/^(rep\s*\/\s*load range|raspon|range)$/),
    rangeInKg: plan(rangeKg) >= 0,
    day: find(/^(day|dan)$/),
    week: find(/^(week|nedelja|nedjelja|tjedan|sedmica)$/),
    client,
    actualReps: find(reps, client),
    actualLoad: find(kg, client),
    actualRpe: find(/^rpe$/, client),
  };
};

function parseSheet({ name, rows, rowNumbers, notes, hidden, hiddenCells }: Sheet) {
  const weeks = new Map<string, BlockWeek>();
  let week = weekNumber(name) ?? name;
  const split = new Map<string, number>();
  let header: ReturnType<typeof columns>,
    section = 0,
    current: PlannedMove | undefined;
  let day = '',
    pending = '';
  let resultCount = 0,
    headerRow = 0,
    exerciseRow = 0,
    lastDay = -1;
  let clientVerified = false;
  const skipped = [...hidden].sort((a, b) => a - b);
  let skipIndex = 0;
  for (const [index, row] of rows.entries()) {
    const number = rowNumbers[index];
    // A removed/hidden exercise label must never donate its children to the preceding movement.
    while (skipIndex < skipped.length && skipped[skipIndex] < number) {
      const occupied = hiddenCells.get(skipped[skipIndex++]);
      if (
        header &&
        (occupied?.has(header.exercise) || occupied?.has(header.day) || occupied?.has(header.week))
      )
        current = undefined;
    }
    const values = row.filter(Boolean);
    const found = columns(row);
    if (found) {
      header = found;
      headerRow = number;
      lastDay = -1;
      const labels = rows[index - 1] ?? [];
      // Writer supports the verified trainer template only. Other layouts are readable.
      clientVerified =
        rowNumbers[index - 1] === number - 1 &&
        found.exercise === 4 &&
        found.s === 19 &&
        found.r === 22 &&
        found.load === 24 &&
        found.effort === 27 &&
        clean(labels[4]) === 'trener' &&
        clean(labels[43]) === 'klijent' &&
        found.client === 43 &&
        found.actualReps === 46 &&
        found.actualLoad === 48 &&
        found.actualRpe === 50 &&
        found.feedback === 52;
      current = undefined;
      section++;
      day = pending || 'Day ' + section;
      pending = '';
      continue;
    }
    const days = row.map(dayIndex);
    if (days.filter((i) => i >= 0).length >= 2) {
      days.forEach((weekday, col) => {
        const d = slot(rows[index + 1]?.[col]);
        if (weekday >= 0 && d) split.set(d, weekday);
      });
      continue;
    }
    if (values.length === 1 && weekNumber(values[0])) {
      week = weekNumber(values[0])!;
      section = 0;
      header = undefined;
      continue;
    }
    if (!header) {
      if (values.length === 1 && (slot(values[0]) || dayIndex(values[0]) >= 0)) pending = values[0];
      continue;
    }
    const h = header;
    const title = row[h.exercise]?.trim();
    if (/^(notes?|napomen[ea]|belesk[ae])\b/.test(clean(title))) {
      const info = weeks.get(week)?.info?.[lastDay];
      if (info) {
        const end = h.client < 0 ? row.length : h.client;
        const inline = title?.replace(/^[^:]*:\s*/, '');
        const parts = [
          inline !== title ? inline : '',
          ...row.slice(h.exercise + 1, end),
          ...(notes.get(number) ?? []),
        ];
        info.notes = parts.filter(Boolean).join('\n') || undefined;
        if (h.client >= 0)
          info.feedback =
            row
              .slice(h.client + 1)
              .filter(Boolean)
              .join('\n') || undefined;
        if (clientVerified && /^feedback celokupnog treninga/.test(clean(row[43]))) info.feedbackRow = number;
      }
      header = undefined;
      current = undefined;
      continue;
    }
    if (/^(trener|set count|tonnage)\b/.test(clean(title))) {
      header = undefined;
      continue;
    }
    const label = row[h.day] ?? row.slice(0, h.exercise).find((v) => slot(v) || dayIndex(v) >= 0);
    if (label && clean(label) !== clean(day)) {
      day = label;
      current = undefined;
    }
    const w = row[h.week];
    if (w && (weekNumber(w) ?? w) !== week) {
      week = weekNumber(w) ?? w;
      current = undefined;
    }
    const combo = row[h.combined]?.match(/^(\d+)\s*[x×]\s*(.+)$/i);
    const count = integer(h.combined >= 0 ? combo?.[1] : row[h.s]);
    const reps = pick(h.combined >= 0 ? combo?.[2] : row[h.r]);
    const dayNo = slot(day) ?? (/^[1-7]$/.test(day) ? day : undefined);
    const weekday = dayNo ? (split.get(dayNo) ?? Number(dayNo) - 1) : dayIndex(day);
    if (weekday < 0 || weekday > 6) continue;
    const actualCount = integer(row[h.client]);
    const rawRpe = pick(row[h.actualRpe]);
    const actual =
      actualCount > 0
        ? parseSet(
            row[h.actualLoad] ?? '',
            row[h.actualReps] ?? '',
            rawRpe && /^\d+([.,]\d+)?$/.test(rawRpe) ? rawRpe : '',
          )
        : null;
    if (title) {
      exerciseRow = number;
      current = { name: title, steps: [], results: [] };
    }
    if (!current || (!title && !count && !reps && !actual && !row[h.feedback] && !row[h.load])) continue;
    if (!weeks.has(week))
      weeks.set(week, {
        name: /^\d+$/.test(week) ? 'Nedelja ' + week : week,
        sheet: name,
        visibleRowsOnly: true,
        info: {},
        days: {},
      });
    const blockWeek = weeks.get(week)!;
    lastDay = weekday;
    blockWeek.info![weekday] ??= { dayNo };
    if (dayNo && !split.has(dayNo)) blockWeek.numbered = true;
    const moves = (blockWeek.days[weekday] ??= []);
    if (moves.at(-1) !== current) moves.push(current);
    if (row[h.feedback]) current.note = [current.note, row[h.feedback]].filter(Boolean).join('\n');
    if (count || reps || row[h.load] || actual || title) {
      const step: Prescription = {
        count,
        reps: reps ?? '',
        row: number,
        cellNote: notes.get(number)?.join('\n'),
        feedback: row[h.feedback],
        client:
          h.client < 0
            ? undefined
            : {
                count: row[h.client],
                reps: row[h.actualReps],
                load: row[h.actualLoad],
                effort: row[h.actualRpe],
              },
        destination:
          clientVerified && count && reps && exerciseRow > headerRow
            ? { sheet: name, header: headerRow, exerciseRow }
            : undefined,
        video: row[h.video],
        previous:
          h.previous >= 0 && h.client > h.previous
            ? row
                .slice(h.previous, h.client)
                .filter(Boolean)
                .join(' ')
                .replace(/^\d+\s*[x×]$/i, '') || undefined
            : undefined,
        load: pick(row[h.load]),
        effort: pick(row[h.effort]),
        tempo: pick(row[h.tempo]),
        range: row[h.range],
        rangeInKg: h.rangeInKg || undefined,
      };
      const first = current.steps[0];
      if (first && loadChoice(first) && !first.load && step.load === '0') step.awaitingLoad = true;
      current.steps.push(step);
    }
    if (actual) {
      resultCount += actualCount;
      if (resultCount > 10000) throw new ImportError('Previše serija za jedan list treninga.');
      for (let i = 0; i < actualCount; i++) current.results.push(actual);
    }
  }
  return [...weeks.values()];
}

export class NoVisibleRows extends ImportError {}

export function importPlan(bytes: Uint8Array) {
  const sheets = readWorkbook(bytes);
  const weeks = sheets.flatMap(parseSheet);
  if (!weeks.length && sheets.some((s) => s.hidden.size > 0))
    throw new NoVisibleRows('Nema vidljivih vežbi u tabeli. Proveri izabrani blok.');
  if (!weeks.length)
    throw new ImportError('Nema prepoznatih treninga. Proveri kolone za vežbu, serije i ponavljanja.');
  if (JSON.stringify(weeks).length > 1500000) throw new ImportError('Izaberi manji fajl sa jednim blokom.');
  return weeks;
}
