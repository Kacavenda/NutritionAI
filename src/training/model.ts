import type {ScheduleVersion,SkippedDose} from '../domain/adherence';
import type { Recipe } from '../domain/meals';
import type { Routine, Dose, NutrientValues } from '../domain/supplements';
import { localDate, shiftDay, weekDates } from '../domain/summary';

export function planDate(day?: string) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < '1900-01-01' || day > '9998-12-31')
    return localDate();
  return Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day
    ? day
    : localDate();
}
export type SetLog = { kg: number; reps: number; rpe: number | null };
export type Prescription = {
  count: number;
  reps: string;
  load?: string;
  awaitingLoad?: boolean;
  effort?: string;
  tempo?: string;
  range?: string;
  rangeInKg?: boolean;
  video?: string;
  previous?: string;
  row?: number;
  feedback?: string;
  cellNote?: string;
  client?: { count?: string; reps?: string; load?: string; effort?: string };
  destination?: { header: number; exerciseRow: number; sheet: string };
};
export type PlannedMove = { name: string; steps: Prescription[]; results: SetLog[]; note?: string };
export type DayInfo = { dayNo?: string; notes?: string; feedback?: string; feedbackRow?: number };
export type BlockWeek = {
  name: string;
  sheet?: string;
  visibleRowsOnly?: true;
  info?: Record<number, DayInfo>;
  days: Record<number, PlannedMove[]>;
  numbered?: boolean;
};
export type BlockFolder = { id: string; name: string; blockIds: string[] };
export type Block = {
  id: string;
  source: Source;
  weeks: BlockWeek[];
  readAt: number;
  live?: boolean;
  grant?: string;
  week?: number;
};
export type Move = {
  name: string;
  target: number;
  reps: string;
  rpe: number | null;
  steps?: Prescription[];
  sets: SetLog[];
  // Sorted zero-based plan slots. Never insert placeholders into performance data.
  skipped?: number[];
  note: string;
};
export function coveredSets(move: Move) {
  return move.sets.length + (move.skipped?.length ?? 0);
}

// Map a compact result index back to the original slot, including skipped sets.
export function planIndex(move: Move, index: number) {
  for (const slot of move.skipped ?? []) {
    if (slot > index) break;
    index++;
  }
  return index;
}

export function skipSet(move: Move): Move {
  const index = coveredSets(move);
  return index >= move.target ? move : { ...move, skipped: [...(move.skipped ?? []), index] };
}

export function recordSet(move: Move, slot: number, set: SetLog) {
  const skipped = move.skipped ?? [];
  const index = slot - skipped.filter((s) => s < slot).length;
  const sets = move.sets.slice();
  sets.splice(index, skipped.includes(slot) ? 0 : 1, set);
  return { move: { ...move, sets, skipped: skipped.filter((s) => s !== slot) }, index };
}

export type Source = { name: string; provider: 'Google Sheets' | 'Excel'; link: string; blockId?: string };
export type Workout = {
  id: string;
  day: string;
  name: string;
  source: string;
  sourceRef?: Source;
  planSlot?: string;
  initialMoves?: number;
  sent?: Record<string, (string | number | null)[]>;
  origin?: { sheet: string; week: string; day: number; fileKey: string };
  started: number;
  paused: number | null;
  breakUntil: number;
  elapsedPause: number;
  minutes?: number;
  moves: Move[];
  unlisted?: Move[];
  active: number;
  note: string;
};
export function startWorkout(
  id: string,
  day: string,
  moves: Move[],
  source?: Source,
  started = Date.now(),
): Workout {
  return {
    id,
    day,
    name: planName(moves.map((move) => move.name)),
    source: source?.name ?? 'Moj plan',
    // A block ID is enough to preserve the origin without copying private links into each workout.
    sourceRef: source?.blockId ? { ...source, link: '' } : source,
    started,
    paused: null,
    breakUntil: 0,
    elapsedPause: 0,
    initialMoves: moves.length,
    moves,
    active: 0,
    note: '',
  };
}
export type Schedule = Record<string, string[]>;
export type Ratings = { scores: number[]; note: string };
export type Training = {
  plan: Schedule;
  blocks: Block[];
  blockFolders?: BlockFolder[];
  receivedBlockBatch?: string;
  pendingSheets?: { name: string; link: string }[];
  source?: Source;
  draft?: Source;
  active?: Workout;
  held?: Workout[];
  history: Workout[];
  custom: string[];
  weeks: Record<string, Ratings>;
  notices: { updates: boolean; alerts: boolean; water: boolean };
  favorites: string[];
  extraFavorites?: string[];
  finishedDays?: string[];
  routineHistory?: ScheduleVersion[];
  skippedDoses?: SkippedDose[];
  supplements?: Routine[];
  doses?: Dose[];
  microGoals?: NutrientValues;
  favoriteFoods?: string[];
  recipes?: Recipe[];
  notes: Record<string, string>;
};
export const examplePlan: Schedule = {
  0: [
    'Sumo dizanje',
    'Takmičarski benč',
    'Hiperekstenzija',
    'Veslanje na sajli',
    'Biceps pregib',
    'Zadnje rame',
  ],
  2: [
    'High bar čučanj',
    'Benč sa podignutim nogama',
    'Rumunsko dizanje',
    'Hip thrust',
    'Lat mašina',
    'Triceps na sajli',
  ],
  3: [
    'Dizanje sa pauzom',
    'Rumunsko dizanje',
    'Benč sa pauzom',
    'Hip thrust',
    'Veslanje',
    'Potisak iznad glave',
  ],
  5: ['Takmičarski čučanj', 'Takmičarski benč', 'Leg press', 'Veslanje', 'Triceps na sajli', 'Biceps pregib'],
};
export function planName(moves: string[]) {
  if (!moves.length) return 'Dan odmora';
  if (moves.length === 1) return moves[0];
  const short = moves.slice(0, 2).map((name, i) => {
    if (/čučanj|squat/i.test(name)) return 'čučanj';
    if (/benč|bench/i.test(name)) return 'benč';
    if (/dizanje|deadlift/i.test(name)) return 'mrtvo dizanje';
    return i === 0 ? name : name.toLowerCase();
  });
  const title = [...new Set(short)].join(' i ');
  return title[0].toUpperCase() + title.slice(1);
}
export const moveFor = (name: string, i: number): Move => ({
  name,
  target: i < 2 ? 3 : 2,
  reps: i === 0 || name.toLowerCase().includes('benč') ? '5' : '8–12',
  rpe: name.toLowerCase().includes('benč') ? 7 : 8,
  sets: [],
  note: '',
});
export const estimate = (kg: number, reps: number) => (reps === 1 ? kg : kg * (1 + reps / 30));
export function parseSet(kg: string, reps: string, rpe: string): SetLog | null {
  const decimal = (v: string) => (/^\d+([,.]\d{1,3})?$/.test(v.trim()) ? Number(v.replace(',', '.')) : NaN);
  const k = decimal(kg),
    n = decimal(reps),
    r = rpe.trim() ? decimal(rpe) : null;
  if (
    !(k >= 0 && k <= 2000 && Number.isInteger(n) && n > 0 && n <= 1000 && (r === null || (r >= 1 && r <= 10)))
  )
    return null;
  return { kg: k, reps: n, rpe: r };
}
export function elapsed(w: Workout, now: number) {
  return Math.max(0, Math.floor(((w.paused ?? now) - w.started - w.elapsedPause) / 1000));
}
export function pause(w: Workout, now: number): Workout {
  return w.paused === null
    ? { ...w, paused: now }
    : {
        ...w,
        paused: null,
        elapsedPause: w.elapsedPause + now - w.paused,
        breakUntil: w.breakUntil + now - w.paused,
      };
}
export function hasWorkoutData(workout: Workout) {
  return !!(
    workout.note.trim() ||
    Object.keys(workout.sent ?? {}).length ||
    [...workout.moves, ...(workout.unlisted ?? [])].some((m) => coveredSets(m) || m.note.trim())
  );
}

// A saved session keeps its original source, elapsed time, notes and client write receipts.
export function switchWorkout(data: Training, target: Workout, now = Date.now()): Partial<Training> {
  const current = data.active;
  if (current?.id === target.id) return { active: target };
  const held = (data.held ?? []).filter((item) => item.id !== target.id && item.id !== current?.id);
  if (current && (current.moves.length || hasWorkoutData(current))) {
    held.unshift(current.paused === null ? pause(current, now) : current);
  }
  return { active: target.paused === null ? target : pause(target, now), held };
}

export const metrics = ['Težina', 'Obim', '1RM', 'Pon.'];
export const periods = [7, 30, 90, 0] as const;
export type Comparison = { reps?: number; kg?: number };
export type TrainingDay = {
  day: string;
  value: number;
  sets: SetLog[];
  best: SetLog;
  workouts: Workout[];
};

export function setValue(set: SetLog, metric: number) {
  if (metric === 1) return set.kg * set.reps;
  if (metric === 2) return estimate(set.kg, set.reps);
  if (metric === 3) return set.reps;
  return set.kg;
}
export function results(
  history: Workout[],
  name: string,
  metric: number,
  { from, to, reps, kg }: Comparison & { from?: string; to?: string } = {},
): TrainingDay[] {
  const days = new Map<string, TrainingDay>();
  for (const w of history) {
    if ((from && w.day < from) || (to && w.day > to)) continue;
    const sets = w.moves
      .filter((m) => m.name === name)
      .flatMap((m) => m.sets)
      .filter((s) => (reps === undefined || s.reps === reps) && (kg === undefined || s.kg === kg));
    if (!sets.length) continue;
    const row: TrainingDay = days.get(w.day) ?? {
      day: w.day,
      value: 0,
      best: sets[0],
      sets: [],
      workouts: [],
    };
    row.workouts.push(w);
    for (const set of sets) {
      row.sets.push(set);
      const value = setValue(set, metric);
      const best = setValue(row.best, metric);
      if (value > best || (value === best && set.reps > row.best.reps)) row.best = set;
      row.value = metric === 1 ? row.value + value : Math.max(row.value, value);
    }
    days.set(w.day, row);
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export function dateWindow(days: number, to: string) {
  return { from: days ? shiftDay(to, 1 - days) : undefined, to };
}
export function difference(series: TrainingDay[]) {
  const first = series[0],
    last = series.at(-1);
  if (series.length < 2 || !last) return null;
  const delta = Math.round((last.value - first.value) * 1000) / 1000;
  return { delta, percent: first.value ? (100 * delta) / first.value : null };
}

export function sortedHistory(history: Workout[]) {
  return [...history].sort((a, b) => b.day.localeCompare(a.day) || b.started - a.started);
}

export function previousMove(history: Workout[], current: Workout, name: string) {
  for (const w of sortedHistory(history)) {
    if (w.day > current.day || (w.day === current.day && w.started >= current.started)) continue;
    const move = w.moves.find((m) => m.name === name && m.sets.length);
    if (move) return move;
  }
}
export { safeSource } from './source';
export function freshTraining(demo: boolean, today: string): Training {
  const state: Training = {
    plan: {},
    blocks: [],
    history: [],
    custom: [],
    weeks: {},
    notices: { updates: true, alerts: true, water: false },
    favorites: ['Kalijum', 'Natrijum', 'Magnezijum'],
    notes: {},
  };
  if (!demo) return state;
  state.plan = Object.fromEntries(Object.entries(examplePlan).map(([day, names]) => [day, [...names]]));
  state.source = { name: 'Blok 01 · Snaga', provider: 'Google Sheets', link: '' };
  const start = weekDates(today)[0];
  for (const offset of [-21, -14, -7, 0]) {
    const day = shiftDay(start, offset);
    const m = moveFor('High bar čučanj', 0);
    m.sets = Array.from({ length: 3 }, () => ({ kg: offset === 0 ? 120 : 115, reps: 5, rpe: 8 }));
    state.history.unshift({
      id: 'sample' + day,
      day,
      name: 'Čučanj i benč',
      source: state.source.name,
      started: Date.parse(day),
      minutes: 56,
      paused: null,
      elapsedPause: 0,
      breakUntil: 0,
      moves: [m],
      active: 0,
      note: '',
    });
  }
  return state;
}
