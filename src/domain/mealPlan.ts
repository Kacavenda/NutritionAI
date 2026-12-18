import { validCalendarDay, type JournalEntry } from './journal';
import { mealEntries, scaledIngredient, type Ingredient } from './meals';
import { localDate } from './summary';

export type MealTemplate = {
  name: string;
  items: Ingredient[];
  unit: 'g' | 'ml' | 'portion' | 'cooked';
  basis: number;
  quantity: number;
};
export type MealPlan = MealTemplate & {
  id: string;
  day: string;
  label: string;
  logged?: { id: string; revision: number; updated: string }[];
};
export type PlanChange = { before?: MealPlan; after?: MealPlan };

export function planItems(plan: MealTemplate) {
  if (
    !(plan.basis > 0 && plan.quantity > 0) ||
    !plan.items.length ||
    (plan.unit === 'cooked' && plan.quantity > plan.basis)
  )
    throw Error('Proveri količinu. Porcija ne može biti veća od spremljenog jela.');
  return plan.items.map((i) => scaledIngredient(i, plan.quantity / plan.basis));
}
export function applyPlanChange(list: MealPlan[] = [], { before, after }: PlanChange) {
  const id = before?.id ?? after?.id;
  const current = list.find((p) => p.id === id);
  if (!id || JSON.stringify(current) !== JSON.stringify(before) || (after && after.id !== id))
    throw Error('Plan je u međuvremenu izmenjen. Otvori ga ponovo.');
  if (after) {
    if (!validCalendarDay(after.day) || after.day > '9998-12-31' || !after.name.trim())
      throw Error('Proveri obrok i datum.');
    // Validate with the journal's limits without admitting future dates into the diary.
    mealEntries(planItems(after), localDate(), after.label, () => id);
  }
  if (!after) return list.filter((p) => p.id !== id);
  return before ? list.map((p) => (p.id === id ? after : p)) : [...list, after];
}
export function confirmPlan(before: MealPlan, newId: () => string, now = new Date()) {
  if (before.logged) throw Error('Obrok je već potvrđen.');
  const changes = mealEntries(planItems(before), before.day, before.label, newId, now);
  const logged = changes.map(({ entry: e }) => ({
    id: e.id,
    revision: e.local_revision,
    updated: e.updated_at,
  }));
  return { changes, plan: { before, after: { ...before, logged } } };
}
export function unchangedMeal(p: MealPlan, entries: JournalEntry[]) {
  return (
    !!p.logged?.length &&
    p.logged.every((ref) =>
      entries.some(
        (e) =>
          e.id === ref.id &&
          e.local_revision === ref.revision &&
          e.updated_at === ref.updated &&
          !e.deleted_at,
      ),
    )
  );
}
export function undoPlan(before: MealPlan, entries: JournalEntry[], newId: () => string, now = new Date()) {
  if (!unchangedMeal(before, entries)) throw Error('Unos je izmenjen u dnevniku. Izmene su sačuvane.');
  const stamp = now.toISOString();
  const changes = before.logged!.map((ref) => {
    const entry = entries.find((e) => e.id === ref.id)!;
    return {
      entry: {
        ...entry,
        deleted_at: stamp,
        updated_at: stamp,
        dirty: 1,
        local_revision: entry.local_revision + 1,
      },
      operationId: newId(),
      baseRevision: entry.local_revision,
    };
  });
  return { changes, plan: { before, after: { ...before, logged: undefined } } };
}
