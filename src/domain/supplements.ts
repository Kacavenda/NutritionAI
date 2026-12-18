import { trackedList, microNumber, type NutrientName } from './nutrientNames';
export const doseUnits = ['Kapsula', 'Tableta', 'Merica', 'g'] as const;
export type DoseUnit = (typeof doseUnits)[number];
export type CountUnit = Exclude<DoseUnit, 'g'>;
export type UnitWeights = Partial<Record<CountUnit, number>>;
export type NutrientValues = Partial<Record<NutrientName, number>>;
type Serving = {
  productId?: string;
  // The label basis and values never change when the logging unit changes.
  // Old reminders and snapshots used a single unit for both.
  unit?: DoseUnit;
  labelUnit?: DoseUnit;
  gramsPerUnit?: UnitWeights;
  quantity?: number;
  basis?: number;
  values?: NutrientValues;
};
export type Routine = Serving & { id: string; name: string; time: string; notify: boolean; takenOn?: string };
// Snapshot the label as well as the actual quantity. Future edits to a reminder
// must never change earlier intakes, even if the reminder is removed.
export type Dose = Omit<Routine, 'notify' | 'takenOn'> & { date: string; quantity: number };
export function doseText(serving: Serving, quantity = serving.quantity ?? 1) {
  const unit = serving.unit?.toLowerCase() ?? 'doza';
  const singular = quantity % 10 === 1 && quantity % 100 !== 11;
  const few = quantity % 10 >= 2 && quantity % 10 <= 4 && !(quantity % 100 >= 12 && quantity % 100 <= 14);
  return (
    microNumber(quantity) +
    ' ' +
    (unit === 'g' || singular ? unit : unit.slice(0, -1) + (few || !Number.isInteger(quantity) ? 'e' : 'a'))
  );
}
export function convertDose(quantity: number, from: DoseUnit, to: DoseUnit, weights: UnitWeights = {}) {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  if (from === to) return quantity;
  const source = from === 'g' ? 1 : weights[from];
  const target = to === 'g' ? 1 : weights[to];
  if (!source || source <= 0 || !target || target <= 0) return null;
  const result = (quantity * source) / target;
  return Number.isFinite(result) && result > 0 ? result : null;
}
export function doseValues(serving: Serving, quantity = serving.quantity ?? 1) {
  const out: NutrientValues = {};
  const basis = serving.basis ?? 1;
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(basis) || basis <= 0)
    throw Error('Količina mora biti veća od nule.');
  const amount =
    serving.unit && serving.labelUnit
      ? convertDose(quantity, serving.unit, serving.labelUnit, serving.gramsPerUnit)
      : quantity;
  if (amount === null) throw Error('Unesi težinu jedinice u gramima.');
  for (const name of trackedList) {
    const value = serving.values?.[name];
    if (value == null) continue;
    if (value < 0 || !Number.isFinite((value * amount) / basis))
      throw Error('Proveri vrednosti sa deklaracije.');
    out[name] = (value * amount) / basis;
  }
  return out;
}
export function recordDose(
  list: Routine[],
  history: Dose[],
  item: Routine | Dose,
  date: string,
  quantity: number | null,
) {
  const doses = history.filter((d) => d.id !== item.id || d.date !== date);
  if (quantity !== null) {
    doseValues(item, quantity);
    const { id, name, time, unit, basis, values, productId } = item;
    doses.push({
      id,
      name,
      time,
      unit,
      ...(item.labelUnit ? { labelUnit: item.labelUnit } : {}),
      ...(item.gramsPerUnit ? { gramsPerUnit: { ...item.gramsPerUnit } } : {}),
      basis,
      values: values && { ...values },
      ...(productId ? { productId } : {}),
      date,
      quantity,
    });
  }
  return {
    doses,
    supplements: list.map((r) =>
      r.id === item.id ? { ...r, takenOn: quantity === null ? undefined : date } : r,
    ),
  };
}
export function reminderTime(input: string) {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(input.trim());
  if (!match || +match[1] > 23 || +match[2] > 59) throw Error('Upiši vreme od 00:00 do 23:59.');
  return match[1].padStart(2, '0') + ':' + match[2];
}
export function routineList(current: Routine[], next: Routine) {
  const name = next.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 100) throw Error('Upiši naziv suplementa do 100 znakova.');
  const time = reminderTime(next.time);
  if (current.some((r) => r.id !== next.id && r.name.toLowerCase() === name.toLowerCase() && r.time === time))
    throw Error('Taj suplement već ima podsetnik u izabrano vreme.');
  return [...current.filter((r) => r.id !== next.id), { ...next, name, time }].sort((a, b) =>
    a.time.localeCompare(b.time),
  );
}
export function toggleTaken(list: Routine[], id: string, today: string) {
  return list.map((r) => (r.id === id ? { ...r, takenOn: r.takenOn === today ? undefined : today } : r));
}
export function reminderDetail(list: Routine[], today: string) {
  const taken = list.filter((r) => r.takenOn === today).length;
  if (!list.length) return 'Izaberi suplement i vreme';
  return (
    'Danas ' +
    taken +
    ' od ' +
    list.length +
    (taken === list.length ? ' · Sve označeno' : ' · ' + list.find((r) => r.takenOn !== today)?.time)
  );
}
