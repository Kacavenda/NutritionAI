import { asMove, hasVisibleRows, setCount } from './blocks';
import { fileKey, sourceFor, weekFor, onDay, type WriteKind } from './live';
import { startWorkout, switchWorkout, type Training, type Workout, type BlockWeek } from './model';

type Entry = {
  kind: WriteKind;
  row: number;
  exerciseRow: number;
  exercise: string;
  count: number;
  reps: string;
  values: (number | string | null)[];
};
export type ResetPayload = {
  confirmReset: true;
  workout: string;
  sheet: string;
  header: number;
  entries: Entry[];
};
const changed = () => new Error('Plan ili trening se promenio. Osveži plan i proveri izabrani dan.');

export function prepareReset(data: Training, w: Workout) {
  if (data.active?.id !== w.id && !data.history.some((v) => v.id === w.id)) throw changed();
  const receipts = Object.entries(w.sent ?? {});
  const block = sourceFor(data, w);
  const week = block && weekFor(block, w);
  const day = w.origin?.day;
  if (
    w.origin &&
    (!block ||
      !week ||
      !hasVisibleRows(week) ||
      day === undefined ||
      !week.days[day]?.some((m) => setCount(m) > 0))
  )
    throw changed();
  if (!receipts.length) return;
  if (
    !block?.live ||
    !block.grant ||
    !week?.sheet ||
    day === undefined ||
    !fileKey(block).startsWith('google/') ||
    !onDay(w, block, week, day)
  )
    throw Error('Za brisanje iz tabele uključi upis za ovaj blok na uparenom telefonu.');
  const moves = week.days[day];
  const entries: Entry[] = [];
  const headers = new Set<number>();
  for (const [key, values] of receipts) {
    const parts = /^(set|exercise|day)-(\d+)$/.exec(key);
    if (!parts) throw changed();
    const kind = parts[1] as WriteKind;
    const row = Number(parts[2]);
    if (kind === 'day' && row !== week.info?.[day]?.feedbackRow) throw changed();
    const src = kind === 'day' ? moves[0] : moves.find((m) => m.steps.some((s) => s.row === row));
    const step = kind === 'day' ? src?.steps[0] : src?.steps.find((s) => s.row === row);
    const dest = step?.destination;
    if (
      !src ||
      !step ||
      !dest ||
      dest.sheet !== week.sheet ||
      !w.moves.some(
        (m) =>
          m.name === src.name &&
          m.steps?.some(
            (s) =>
              s.row === step.row &&
              s.destination?.exerciseRow === dest.exerciseRow &&
              s.destination.header === dest.header &&
              s.destination.sheet === dest.sheet &&
              s.count === step.count &&
              s.reps === step.reps,
          ),
      )
    )
      throw changed();
    if (
      [data.active, ...(data.held ?? []), ...data.history].some(
        (other) =>
          other &&
          other.id !== w.id &&
          other.started >= w.started &&
          onDay(other, block, week, day) &&
          other.sent?.[key],
      )
    )
      throw Error('Noviji trening već koristi ta polja. Njegovi rezultati ostaju sačuvani.');
    headers.add(dest.header);
    entries.push({
      kind,
      row,
      exercise: src.name,
      exerciseRow: dest.exerciseRow,
      count: step.count,
      reps: step.reps,
      values,
    });
  }
  if (headers.size !== 1) throw changed();
  const body: ResetPayload = {
    confirmReset: true,
    workout: w.id,
    sheet: week.sheet,
    header: [...headers][0],
    entries,
  };
  return { block, body };
}

// Do not discard write receipts until both the service and the refreshed plan agree.
export function verifiedReset(weeks: BlockWeek[], w: Workout, body: ResetPayload, loads: number[]) {
  const week = weeks.find((v) => v.sheet === body.sheet && v.name === w.origin?.week);
  if (!week || !hasVisibleRows(week) || !w.origin) return false;
  const day = w.origin.day;
  return body.entries.every((e) => {
    if (e.kind === 'day') return week.info?.[day]?.feedbackRow === e.row && !week.info[day].feedback;
    const step = week.days[day]
      ?.find((m) => m.name === e.exercise && m.steps[0]?.row === e.exerciseRow)
      ?.steps.find((s) => s.row === e.row && s.destination?.header === body.header);
    if (!step) return false;
    if (e.kind === 'exercise') return !step.feedback;
    return (
      !step.client?.load &&
      !step.client?.reps &&
      !step.client?.effort &&
      (!loads.includes(e.row) || !step.load)
    );
  });
}

export function restartWorkout(
  data: Training,
  w: Workout,
  id: string,
  now: number,
  weeks?: BlockWeek[],
): Partial<Training> {
  const old = data.active?.id === w.id ? data.active : data.history.find((v) => v.id === w.id);
  if (!old || JSON.stringify(old.sent) !== JSON.stringify(w.sent)) throw changed();
  const original = sourceFor(data, w);
  const block =
    original && weeks ? { ...original, weeks, readAt: Math.max(now, original.readAt + 1) } : original;
  if (weeks && !block) throw changed();
  const week = block && weekFor(block, w);
  const moves = w.origin
    ? week?.days[w.origin.day]?.filter((m) => setCount(m) > 0).map(asMove)
    : w.moves
        .slice(0, w.initialMoves ?? w.moves.length)
        .map((m) => ({ ...m, sets: [], skipped: undefined, note: '' }));
  if (!moves?.length) throw changed();
  const fresh = {
    ...startWorkout(id, w.day, moves, block?.source ?? w.sourceRef, now),
    source: w.source,
    origin: w.origin,
    planSlot: w.planSlot,
    name: w.name,
  };
  const rest = data.active?.id === w.id ? {} : switchWorkout(data, fresh, now);
  return {
    ...rest,
    active: fresh,
    history: data.history.filter((v) => v.id !== w.id),
    ...(block && weeks ? { blocks: data.blocks.map((v) => (v === original ? block : v)) } : {}),
  };
}
