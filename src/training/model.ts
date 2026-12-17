import { localDate, shiftDay, weekDates } from '../domain/summary';

export function planDate(day?: string) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < '1900-01-01' || day > '9998-12-31')
    return localDate();
  return Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day
    ? day
    : localDate();
}
export type SetLog = { kg: number; reps: number; rpe: number | null };
export type Move = { name: string; target: number; reps: string; rpe: number; sets: SetLog[]; note: string };
export type Source = { name: string; provider: 'Google Sheets' | 'Excel'; link: string };
export type Workout = {
  id: string;
  day: string;
  name: string;
  source: string;
  sourceRef?: Source;
  started: number;
  paused: number | null;
  breakUntil: number;
  elapsedPause: number;
  minutes?: number;
  moves: Move[];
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
    sourceRef: source,
    started,
    paused: null,
    breakUntil: 0,
    elapsedPause: 0,
    moves,
    active: 0,
    note: '',
  };
}
export type Schedule = Record<string, string[]>;
export type Ratings = { scores: number[]; note: string };
export type Training = {
  plan: Schedule;
  source?: Source;
  draft?: Source;
  active?: Workout;
  history: Workout[];
  custom: string[];
  weeks: Record<string, Ratings>;
  notices: { updates: boolean; alerts: boolean; water: boolean };
  favorites: string[];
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
export function safeSource(link: string, provider: Source['provider']) {
  try {
    const u = new URL(link.trim());
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    if (provider === 'Google Sheets')
      return u.hostname === 'docs.google.com' && /^\/spreadsheets\/d\/[a-zA-Z0-9_-]+/.test(u.pathname);
    return (
      /(^|\.)(?:1drv\.ms|sharepoint\.com|onedrive\.live\.com|office\.com|officeapps\.live\.com|excel\.cloud\.microsoft)$/.test(
        u.hostname,
      ) || /\.xlsx?$/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}
export function freshTraining(demo: boolean, today: string): Training {
  const state: Training = {
    plan: {},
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
