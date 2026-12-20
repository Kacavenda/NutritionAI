import { blockOrder, dayLabel, hasVisibleRows, setCount } from './blocks';
import { exerciseKey } from './comparison';
import { estimate, type Block, type SetLog } from './model';

export type AnalysisMode = 'records' | 'max' | 'volume';
export type AnalysisFilter = {
  mode: AnalysisMode;
  exercise: string | null; // null is the entire program, available only in volume.
  reps: number;
  bySets?: boolean;
};

type Entry = SetLog & { day: string; week: string; count: number };
type Totals = { planned: number; sets: number; reps: number; kg: number };
type WeekResult = Totals & { name: string; entries: Entry[] };
export type BlockResult = Totals & {
  block: Block;
  weeks: WeekResult[];
  best?: Entry;
  score: number | null;
};

const empty = (): Totals => ({ planned: 0, sets: 0, reps: 0, kg: 0 });
function sum(rows: Totals[]) {
  const t = empty();
  for (const r of rows) {
    t.planned += r.planned;
    t.sets += r.sets;
    t.reps += r.reps;
    t.kg += r.kg;
  }
  return t;
}

const valid = (set: SetLog) =>
  Number.isFinite(set.kg) && set.kg >= 0 && Number.isInteger(set.reps) && set.reps > 0;

// Only the imported client results carry actual performance. Each result already
// represents one set, even when a sheet stores several sets in a single row.
export function exerciseLibrary(blocks: Block[]) {
  const library = new Map<string, { name: string; reps: Set<number>; count: number }>();
  for (const block of blocks) {
    for (const week of block.weeks.filter(hasVisibleRows)) {
      for (const move of Object.values(week.days).flat()) {
        const key = exerciseKey(move.name);
        if (!key) continue;
        const item = library.get(key) ?? { name: move.name, reps: new Set<number>(), count: 0 };
        for (const set of move.results) {
          if (!valid(set)) continue;
          item.reps.add(set.reps);
          item.count++;
        }
        library.set(key, item);
      }
    }
  }
  return [...library.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map(({ name, reps }) => ({ name, reps: [...reps].sort((a, b) => a - b) }));
}

function measure(set: SetLog, mode: AnalysisMode) {
  return mode === 'max' ? estimate(set.kg, set.reps) : set.kg;
}

function analyzeBlock(block: Block, filter: AnalysisFilter): BlockResult {
  const { exercise, mode, reps, bySets } = filter;
  const key = exerciseKey(exercise ?? '');
  const whole = exercise === null && mode === 'volume';
  let best: Entry | undefined;
  const weeks: WeekResult[] = [];
  for (const week of block.weeks.filter(hasVisibleRows)) {
    const duplicateName = block.weeks.some(
      (other) => other !== week && hasVisibleRows(other) && other.name === week.name,
    );
    const name = duplicateName ? week.name + ' · ' + week.sheet : week.name;
    const row: WeekResult = { name, entries: [], ...empty() };
    const days = Object.keys(week.days).map(Number);
    const number = (d: number) => Number(week.info?.[d]?.dayNo ?? d + 1);
    for (const d of days.sort((a, b) => number(a) - number(b))) {
      const day = week.info?.[d]?.dayNo ? 'Dan ' + number(d) : dayLabel(week, d);
      for (const move of week.days[d]) {
        if (!whole && exerciseKey(move.name) !== key) continue;
        row.planned += setCount(move);
        let last: Entry | undefined;
        for (const set of move.results) {
          if (!valid(set) || (mode === 'records' && set.reps !== reps) || (mode === 'max' && set.reps > 10))
            continue;
          row.sets++;
          row.reps += set.reps;
          row.kg += set.kg * set.reps;
          if (whole) continue;
          // Collapse identical adjacent sets for display only. Keep the first occurrence of a tie.
          if (last && last.kg === set.kg && last.reps === set.reps && last.rpe === set.rpe) {
            last.count++;
            continue;
          }
          last = { ...set, day, week: name, count: 1 };
          row.entries.push(last);
          if (mode !== 'volume' && (!best || measure(last, mode) > measure(best, mode))) best = last;
        }
      }
    }
    weeks.push(row);
  }
  const totals = sum(weeks);
  const score = !totals.sets ? null : best ? measure(best, mode) : bySets ? totals.sets : totals.kg;
  return { block, weeks, best, score, ...totals };
}

function highest(rows: BlockResult[]) {
  let winner: BlockResult | undefined;
  for (const row of rows) {
    if (row.score !== null && row.score > (winner?.score ?? -1)) winner = row;
  }
  return winner;
}

function previousRecord(rows: BlockResult[], record: BlockResult) {
  // A lighter set earlier in the record block can itself be the preceding record.
  let previous: number | null = null;
  for (const row of rows) {
    for (const week of row.weeks) {
      for (const entry of week.entries) {
        if (entry === record.best) return previous;
        previous = Math.max(previous ?? 0, entry.kg);
      }
    }
  }
  return previous;
}

function rank(rows: BlockResult[]) {
  const ordered = [...rows].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  let place = 0;
  return ordered.map((row, i) => {
    if (row.score !== ordered[i - 1]?.score) place = i + 1;
    return { row, place };
  });
}

export function analyzeExercises(blocks: Block[], filter: AnalysisFilter, ids?: string[]) {
  const all = [...blocks].sort((a, b) => blockOrder(b, a)).map((block) => analyzeBlock(block, filter));
  const available = all.filter((r) => r.score !== null).map((r) => r.block.id);
  const selected = all.filter((r) => !ids || ids.includes(r.block.id));
  const records = filter.mode === 'records';
  const timeline = records ? selected.filter((r) => r.score !== null) : selected;
  const winner = highest(timeline);
  const record = records ? highest(all) : undefined;
  const previous = record ? previousRecord(all, record) : null;
  const ranking = records ? rank(timeline) : timeline.map((row) => ({ row, place: 0 }));
  return {
    timeline,
    ranking,
    winner,
    record,
    previous,
    available,
    total: sum(selected),
    selected: selected.length,
    recorded: selected.filter((r) => r.score !== null).length,
  };
}
export type ExerciseAnalysis = ReturnType<typeof analyzeExercises>;
