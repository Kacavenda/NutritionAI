import { doseValues, type Dose } from './supplements';
import type { ConsumptionEntry, WeightEntry } from './models';

export const PROFILE_TIMEZONE = 'Europe/Belgrade';
export function localDate(date = new Date(), timeZone = PROFILE_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function shiftDay(day: string, offset: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
export function weekDates(day: string): string[] {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const monday = shiftDay(day, -((weekday + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
}
export function dailySummary(entries: ConsumptionEntry[], day: string, doses: Dose[] = []) {
  // Identity is shared by nutrition and fluids. Never merge a second hydration log.
  const rows = [...new Map(entries.map((row) => [row.id, row])).values()]
    .filter((row) => row.local_date === day && !row.deleted_at && row.confirmed_intake === 1);
  // Only confirmed, dated snapshots contribute. A reminder never counts as food.
  const confirmed = new Map(doses.filter((d) => d.date === day).map((d) => [d.id, d]));
  const labels = [...confirmed.values()]
    .map((d) => doseValues(d))
    .filter((v) => [v.Energija, v.Proteini, v['Ugljeni hidrati'], v.Masti].some((n) => n != null))
    .map((v) => ({
      energy_kcal: v.Energija ?? null,
      protein_g: v.Proteini ?? null,
      carbs_g: v['Ugljeni hidrati'] ?? null,
      fat_g: v.Masti ?? null,
    }));
  const counted = [...rows, ...labels];
  const sum = (key: 'energy_kcal' | 'protein_g' | 'carbs_g' | 'fat_g') => ({
    known: counted.reduce((total, row) => total + (row[key] ?? 0), 0),
    missing: counted.filter((row) => row[key] === null).length,
  });
  const drinks = rows.filter((row) => row.item_kind === 'beverage');
  return {
    energy: sum('energy_kcal'), protein: sum('protein_g'), carbs: sum('carbs_g'), fat: sum('fat_g'),
    fluidMl: drinks.reduce((total, row) => total + row.fluid_ml, 0),
    waterMl: drinks.reduce((total, row) => total + row.plain_water_ml, 0),
    count: counted.length,
  };
}
export function morningSummary(entries: WeightEntry[], day: string) {
  const rows = entries.filter((row) => !row.deleted_at && row.period === 'morning' && row.local_date <= day)
    .sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  // One value per day: latest explicitly morning measurement.
  const daily = [...new Map(rows.map((row) => [row.local_date, row])).values()];
  const week = daily.filter((row) => row.local_date >= shiftDay(day, -6));
  const first = week.at(0);
  const last = week.at(-1);
  return {
    latest: daily.at(-1) ?? null,
    week,
    change: first && last && week.length >= 2 ? last.weight_kg - first.weight_kg : null,
    average: week.length ? week.reduce((sum, row) => sum + row.weight_kg, 0) / week.length : null,
  };
}
export const number = (value: number, digits = 0) => new Intl.NumberFormat('sr-Latn-RS', {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
}).format(value);
