import { recordDose, type Routine, type Dose } from './supplements';
import { shiftDay } from './summary';

export type ScheduleVersion = { from: string; list: Routine[] };
export type SkippedDose = { id: string; date: string };
type History = {
  routineHistory?: ScheduleVersion[];
  supplements?: Routine[];
  skippedDoses?: SkippedDose[];
  doses?: Dose[];
};
export function scheduleFrom(versions: ScheduleVersion[] = [], list: Routine[], from: string) {
  return [
    ...versions.filter((v) => v.from < from),
    { from, list: list.map((r) => ({ ...r, takenOn: undefined })) },
  ];
}
export function markDose(
  data: History,
  item: Routine | Dose,
  date: string,
  quantity: number | null | 'skip',
  today: string,
) {
  if (date > today) throw Error('Buduća doza se ne može potvrditi.');
  const updated = recordDose(
    data.supplements ?? [],
    data.doses ?? [],
    item,
    date,
    quantity === 'skip' ? null : quantity,
  );
  const skippedDoses = (data.skippedDoses ?? []).filter((s) => s.id !== item.id || s.date !== date);
  if (quantity === 'skip') skippedDoses.push({ id: item.id, date });
  return {
    doses: updated.doses,
    skippedDoses,
    ...(date === today ? { supplements: updated.supplements } : {}),
  };
}
export type Status = 'Uzeto' | 'Preskočeno' | 'Bez potvrde' | 'Kasnije';
export type DoseRow = { item: Routine; status: Status; scheduled: boolean };
function summarize(rows: DoseRow[]) {
  const due = rows.filter((r) => r.scheduled && r.status !== 'Kasnije');
  const taken = due.filter((r) => r.status === 'Uzeto').length;
  const skipped = due.filter((r) => r.status === 'Preskočeno').length;
  return {
    due: due.length,
    taken,
    skipped,
    unconfirmed: due.length - taken - skipped,
    percent: due.length ? Math.round((100 * taken) / due.length) : null,
  };
}
export function adherence(data: History, today: string, clock: string, period: 7 | 30) {
  const versions = data.routineHistory ?? scheduleFrom([], data.supplements ?? [], today);
  const groups = new Map<string, DoseRow[]>();
  const days = Array.from({ length: period }, (_, i) => {
    const date = shiftDay(today, i + 1 - period);
    const schedule = versions.filter((v) => v.from <= date).at(-1)?.list ?? [];
    const taken = (data.doses ?? []).filter((d) => d.date === date);
    const rows: DoseRow[] = schedule.map((item) => {
      const dose = taken.find((d) => d.id === item.id);
      const skipped = data.skippedDoses?.some((d) => d.id === item.id && d.date === date);
      const legacy = date === today && data.supplements?.some((r) => r.id === item.id && r.takenOn === date);
      const status: Status =
        dose || legacy
          ? 'Uzeto'
          : skipped
            ? 'Preskočeno'
            : date === today && item.time > clock
              ? 'Kasnije'
              : 'Bez potvrde';
      const row = {
        item: dose ? { ...dose, notify: false } : legacy ? { ...item, takenOn: date } : item,
        status,
        scheduled: true,
      };
      const key = item.productId || item.name.trim().toLowerCase();
      const group = groups.get(key) ?? [];
      group.push(row);
      groups.set(key, group);
      return row;
    });
    // A recorded intake is evidence of that dose, not evidence of a daily schedule.
    for (const dose of taken)
      if (!rows.some((r) => r.item.id === dose.id))
        rows.push({ item: { ...dose, notify: false }, scheduled: false, status: 'Uzeto' });
    return { date, rows, ...summarize(rows) };
  });
  const products = [...groups].map(([key, rows]) => ({
    key,
    name: rows.at(-1)!.item.name,
    ...summarize(rows),
  }));
  return { days, products, start: versions[0]?.from, ...summarize(days.flatMap((d) => d.rows)) };
}
