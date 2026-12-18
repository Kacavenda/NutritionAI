import { buildEntry, draftFor, decimal, type EntryDraft, type JournalEntry } from './journal';

export type Ingredient = Omit<EntryDraft, 'meal' | 'date'> & { metadata?: JournalEntry['ai_metadata'] };
export type Recipe = { id: string; name: string; portions: number; cookedGrams?: number; ingredients: Ingredient[] };
export function ingredientFrom(entry: JournalEntry): Ingredient {
  const { title, kind, quantity, unit, basis, source, energy, protein, carbs, fat } = draftFor(entry);
  return {
    title,
    kind,
    quantity,
    unit,
    basis,
    source,
    energy,
    protein,
    carbs,
    fat,
    // Preserve the source, preparation and nutrient quantities without copying
    // the user's entire original chat message into a reusable template.
    metadata: entry.ai_metadata ? { ...entry.ai_metadata, original_text: '' } : undefined,
  };
}
export function scaledIngredient(item: Ingredient, factor: number): Ingredient {
  if (!Number.isFinite(factor) || factor <= 0) throw Error('Upiši broj porcija veći od nule.');
  const scale = (n: number) => Math.round(n * factor * 1e6) / 1e6;
  const field = (v: string) =>
    item.basis === '100' || !v ? v : String(scale(decimal(v, 'Vrednost', false)!));
  const meta = item.metadata;
  const nutrient = (v: number | null) => (v === null ? null : scale(v));
  return {
    ...item,
    quantity: String(scale(decimal(item.quantity, 'Količina', false)!)),
    energy: field(item.energy),
    protein: field(item.protein),
    carbs: field(item.carbs),
    fat: field(item.fat),
    metadata: meta
      ? {
          ...meta,
          potassium_mg: nutrient(meta.potassium_mg),
          sodium_mg: nutrient(meta.sodium_mg),
          magnesium_mg: nutrient(meta.magnesium_mg),
        }
      : undefined,
  };
}
export function mealEntries(
  items: Ingredient[],
  date: string,
  meal: string,
  newId: () => string,
  now = new Date(),
) {
  if (!items.length) throw Error('Izaberi bar jednu stavku.');
  return items.map(({ metadata, ...item }) => {
    const entry = buildEntry({ ...item, date, meal }, newId(), now);
    if (metadata) entry.ai_metadata = { ...metadata, action_id: newId() };
    return { entry, operationId: newId(), baseRevision: 0 };
  });
}
export function mealTotals(items: Ingredient[]) {
  const sum = (key: 'energy' | 'protein' | 'carbs' | 'fat') => {
    if (!items.length || items.some((i) => !i[key])) return null;
    return items.reduce(
      (total, i) =>
        total + Number(i[key]) * (i.basis === '100' ? Number(i.quantity.replace(',', '.')) / 100 : 1),
      0,
    );
  };
  return { energy: sum('energy'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat') };
}
export function mealGroups(entries: JournalEntry[], date: string) {
  const groups = new Map<string, JournalEntry[]>();
  for (const entry of entries) {
    if (
      entry.local_date !== date ||
      entry.deleted_at ||
      entry.confirmed_intake !== 1 ||
      entry.item_kind === 'supplement'
    )
      continue;
    const key = entry.meal_label ?? '';
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }
  return groups;
}
