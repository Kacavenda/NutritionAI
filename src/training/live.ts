import type { Block, BlockWeek, Move, Training, Workout, Prescription } from './model';
import { coveredSets, planIndex } from './model';
import { asMove, blockMoves, hasVisibleRows, nextStep, setCount } from './blocks';
import { resolveLink } from './source';

export const fileKey = (b: Block) => resolveLink(b.source.link)?.key ?? '';
export function origin(b: Block, week: BlockWeek, day: number) {
  return { sheet: week.sheet ?? week.name, week: week.name, day, fileKey: fileKey(b) };
}
export function sourceFor(data: Training, w: Workout) {
  return data.blocks.find((b) => b.id === w.sourceRef?.blockId && fileKey(b) === w.origin?.fileKey);
}
export function weekFor(b: Block, w: Workout) {
  return b.weeks.find((week) => week.sheet === w.origin?.sheet && week.name === w.origin?.week);
}
export function onDay(w: Workout, b: Block, week: BlockWeek, day: number) {
  return (
    w.sourceRef?.blockId === b.id &&
    w.origin?.fileKey === fileKey(b) &&
    w.origin?.day === day &&
    weekFor(b, w) === week
  );
}
export function applyRead(
  data: Training,
  block: Block,
  weeks: BlockWeek[],
  readAt: number,
): Partial<Training> | undefined {
  const current = data.blocks.find((b) => b.id === block.id);
  if (!current || current.readAt !== block.readAt || fileKey(current) !== fileKey(block)) return;
  const oldWeek = current.weeks[current.week ?? 0];
  const index = weeks.findIndex(
    (w) => w.name === oldWeek?.name && (!oldWeek.sheet || w.sheet === oldWeek.sheet),
  );
  const refreshed = { ...current, weeks, week: Math.max(0, index), readAt };
  const patch: Partial<Training> = { blocks: data.blocks.map((b) => (b === current ? refreshed : b)) };
  const w = data.active;
  if (!w?.origin || sourceFor(data, w) !== current) return patch;
  patch.active = syncWorkout(w, refreshed);
  return patch;
}

// Rebuild prescriptions only for this session's exact file, week and day.
// A personal set or comment survives even if its original plan row disappears.
export function syncWorkout(w: Workout, block: Block): Workout {
  if (!w.origin || w.sourceRef?.blockId !== block.id || fileKey(block) !== w.origin.fileKey) return w;
  const week = weekFor(block, w);
  if (week && !hasVisibleRows(week)) return w;
  const entries = (week?.days[w.origin.day] ?? []).filter((m) => setCount(m) > 0);
  const remaining = new Set(w.moves);
  const selected = w.moves[w.active];
  let active = -1;
  const moves: Move[] = entries.map((entry, index) => {
    const old = w.moves.find(
      (m) => remaining.has(m) && m.name === entry.name && m.steps?.[0]?.row === entry.steps[0]?.row,
    );
    if (!old) return asMove(entry);
    // A changed prefix cannot be used to infer a logged set's new destination.
    for (let i = 0; i < coveredSets(old); i++) {
      if (nextStep(old, i)?.row !== nextStep(entry, i)?.row) return asMove(entry);
    }
    remaining.delete(old);
    if (old === selected) active = index;
    return { ...asMove(entry), sets: old.sets, skipped: old.skipped, note: old.note };
  });
  const name =
    entries
      .slice(0, 2)
      .map((m) => m.name)
      .join(' · ') || 'Trening';
  for (const m of remaining) {
    if (m.steps) continue;
    if (m === selected) active = moves.length;
    moves.push(m);
  }
  const logged = [...(w.unlisted ?? [])];
  for (const m of remaining) {
    if (m.steps && (coveredSets(m) || m.note.trim()))
      logged.push({ ...m, steps: undefined, target: coveredSets(m), reps: '', rpe: null });
  }
  if (active < 0) active = Math.min(w.active, Math.max(0, moves.length - 1));
  return { ...w, name, moves, active, unlisted: logged.length ? logged : undefined };
}

// Only the private journal keeps historical entries that are no longer in the plan.
export function finishWorkout(w: Workout, minutes: number): Workout {
  const moves = [...w.moves, ...(w.unlisted ?? [])];
  return { ...w, moves, unlisted: undefined, minutes };
}

export type WriteKind = 'set' | 'exercise' | 'day';
export type Payload = {
  sheet: string;
  header: number;
  row: number;
  exerciseRow: number;
  exercise: string;
  count: number;
  reps: string;
  load: string;
  kind: WriteKind;
  workout: string;
  mirrorLoad?: true;
  loadRange?: string;
  before: (string | number | null)[];
  result?: { kg: number; reps: number; rpe: number | null; count: number };
  text?: string;
};
function address(m: Pick<Move, 'name'>, step: Prescription) {
  if (!step.destination || !step.row) throw Error('Nema potvrđenog polja „Klijent“.');
  return {
    ...step.destination,
    row: step.row,
    exercise: m.name,
    count: step.count,
    reps: step.reps,
    load: step.load ?? '',
  };
}
export function firstAddress(b: Block) {
  const first = blockMoves(b).find((m) => m.steps[0]?.destination);
  if (!first) throw Error('U ovoj tabeli nema prepoznatog odeljka „Klijent“.');
  return address(first, first.steps[0]);
}
export function prepareWrite(data: Training, w: Workout, kind: WriteKind, index = 0, position = w.active) {
  const b = sourceFor(data, w);
  const week = b && weekFor(b, w);
  const slot = w.origin?.day;
  if (
    !b?.live ||
    !b.grant ||
    !week ||
    !hasVisibleRows(week) ||
    slot === undefined ||
    !fileKey(b).startsWith('google/')
  )
    throw Error('Upis za ovaj blok nije uključen.');
  const m = w.moves[kind === 'day' ? 0 : position];
  if (!m) throw Error('Nema vidljivog reda za upis.');
  if (kind === 'set' && !m.sets[index]) throw Error('Nema potvrđene serije za upis.');
  const step = kind === 'set' ? nextStep(m, planIndex(m, index)) : m.steps?.[0];
  if (!step?.destination || !step.row) throw Error('Ova serija nema odgovarajući red u tabeli.');
  const imported = week.days[slot]?.find(
    (entry) => entry.name === m.name && entry.steps.some((p) => p.row === step.row),
  );
  const src = imported?.steps.find((p) => p.row === step.row);
  if (
    !src ||
    src.destination?.exerciseRow !== step.destination.exerciseRow ||
    src.destination?.header !== step.destination.header ||
    src.count !== step.count ||
    src.reps !== step.reps ||
    (kind === 'set' && (src.load !== step.load || src.range !== step.range)) ||
    src.destination.sheet !== w.origin?.sheet
  )
    throw Error('Raspored se promenio. Proveri plan.');
  const body: Payload = { ...address(m, step), kind, workout: w.id, before: [] };
  const info = week.info?.[slot];
  if (kind === 'day') {
    if (!info?.feedbackRow || !w.note.trim()) throw Error('Proveri komentar i polje za ovaj dan.');
    body.row = info.feedbackRow;
    body.text = w.note.trim();
  } else if (kind === 'exercise') {
    if (coveredSets(m) < m.target) throw Error('Prvo potvrdi poslednju seriju ove vežbe.');
    if (!m.note.trim()) throw Error('Unesi komentar.');
    body.text = m.note.trim();
  }
  const key = kind + '-' + body.row;
  const previous = w.sent?.[key];
  let after: (string | number | null)[];
  if (kind === 'set') {
    const values = m.sets.filter((_, i) => nextStep(m, planIndex(m, i))?.row === step.row);
    const first = values[0];
    if (!first || values.some((s) => s.kg !== first.kg || s.reps !== first.reps || s.rpe !== first.rpe))
      throw Error('Više različitih serija deli jedan red. Ne mogu da ih upišem bez gubitka podataka.');
    // Each visible row may seed its own empty LOAD. Sheets checks formulas and
    // the live layout independently, even when the export shows a blank.
    if (!previous && !src.load && !src.awaitingLoad) {
      body.mirrorLoad = true;
      body.loadRange = src.range ?? '';
    }
    body.result = { ...first, count: values.length };
    const c = step.client;
    if (!previous && (c?.load || c?.reps || c?.effort))
      throw Error('Za ovu seriju već postoji rezultat u tabeli. Proveri ga pre izmene.');
    body.before = previous ?? [c?.count ?? '', '', '', ''];
    after = [values.length, first.reps, first.kg, first.rpe];
  } else {
    if (!previous && (kind === 'day' ? info?.feedback : step.feedback))
      throw Error('Komentar već postoji u tabeli.');
    body.before = previous ?? [''];
    after = [body.text!];
  }
  return { block: b, body, key, after };
}
