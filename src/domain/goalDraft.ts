import { decimal, EMPTY_GOALS, type Goals } from './journal';
import { average, type DayType, type Plan } from './goalPlan';
import { distribute, initialRatios, macroGoals, type Ratios, type Suggestion } from './calorieCalculator';

export const labels = { energy: 'Kalorije', protein: 'Proteini', carbs: 'Ugljeni hidrati', fat: 'Masti' };
function fields(g: Goals) {
  return {
    energy: String(g.energy ?? ''),
    protein: String(g.protein ?? ''),
    carbs: String(g.carbs ?? ''),
    fat: String(g.fat ?? ''),
  };
}
export type Fields = ReturnType<typeof fields>;

export type Draft = {
  split: boolean;
  days: number[];
  fluids: string;
  base: Fields;
  train: Fields;
  rest: Fields;
  ratios: Record<DayType, Ratios>;
  pinned?: DayType;
  problem?: string;
};

function amount(text: string) {
  const n = Number(text.replace(',', '.'));
  return /^\d+([,.]\d+)?$/.test(text) && n > 0 && n <= 1000000 ? n : null;
}

// Recover exact slider percentages when only grams rounded to tenths were stored.
// For a manual split retain the relative calorie contribution of each macro.
function proportions(row: Fields, fallback: Ratios): Ratios {
  const kcal = amount(row.energy);
  const grams = [amount(row.protein), amount(row.carbs), amount(row.fat)];
  if (grams.every((v) => v === null)) return fallback;
  const parts = grams.map((g, i) => (g === null ? ((kcal ?? 0) * fallback[i]) / 100 : g * (i === 2 ? 9 : 4)));
  const total = parts.reduce((a, b) => a + b, 0);
  const ratios = parts.map((v) => (v * 100) / total) as Ratios;
  const nearest = ratios.map(Math.round) as Ratios;
  if (
    nearest.reduce((a, b) => a + b, 0) === 100 &&
    total > 0 &&
    nearest.every((v, i) => Math.abs(ratios[i] - v) < 0.05)
  )
    return nearest;
  return ratios;
}

export function draft(plan: Plan, weight?: number): Draft {
  const base = fields(plan.base),
    train = fields(plan.train),
    rest = fields(plan.rest);
  const ratios = proportions(
    base,
    initialRatios(plan.base.energy ?? 0, plan.base.energy ? weight : undefined),
  );
  const d: Draft = {
    split: plan.split,
    days: plan.days,
    fluids: String(plan.base.fluids ?? ''),
    base,
    train,
    rest,
    ratios: { train: proportions(train, ratios), rest: proportions(rest, ratios) },
  };
  if (!plan.split || !plan.base.energy) return d;
  if (plan.balanceBy) return plan.balanceBy === 'average' ? d : { ...d, pinned: plan.balanceBy };
  // Old drafts could contain two copies of the same flat target.
  if (train.energy === rest.energy && train.energy) return automatic(d);
  if (
    plan.train.energy &&
    plan.rest.energy &&
    train.protein === rest.protein &&
    train.carbs === rest.carbs &&
    train.fat === rest.fat
  ) {
    // Legacy copies may still encode the original flat target in both columns.
    // Recover it only when all three grams match exactly one calorie field.
    const { protein, carbs, fat } = plan.train;
    if (protein && carbs && fat && d.days.length > 0 && d.days.length < 7) {
      const kcal = 4 * (protein + carbs) + 9 * fat;
      const trainMatches = Math.abs(kcal - plan.train.energy) < 1;
      const restMatches = Math.abs(kcal - plan.rest.energy) < 1;
      if (trainMatches !== restMatches) {
        const old = trainMatches ? train : rest;
        const changed = trainMatches ? 'rest' : 'train';
        return balance({ ...d, base: old }, changed, d[changed].energy);
      }
    }
    return {
      ...d,
      train: fields(macroGoals(plan.train.energy, d.ratios.train)),
      rest: fields(macroGoals(plan.rest.energy, d.ratios.rest)),
    };
  }
  return d;
}

export function suggest(d: Draft, s: Suggestion): Draft {
  const { base, train, rest } = distribute(s, d.days.length);
  return {
    ...d,
    base: fields(base),
    train: fields(train),
    rest: fields(rest),
    pinned: undefined,
    problem: undefined,
    ratios: { train: s.ratios, rest: s.ratios },
  };
}

function automatic(d: Draft): Draft {
  const energy = amount(d.base.energy);
  if (!energy) return { ...d, train: d.base, rest: d.base, pinned: undefined, problem: undefined };
  const { train, rest } = distribute({ energy, ratios: d.ratios.train }, d.days.length);
  return {
    ...d,
    train: fields(train),
    rest: fields(macroGoals(rest.energy!, d.ratios.rest)),
    pinned: undefined,
    problem: undefined,
  };
}

function balance(d: Draft, column: DayType, text: string): Draft {
  const kcal = amount(text);
  // Keep the original daily goal even if the user enters calories before selecting weekdays.
  const edited = { ...d, [column]: { ...d[column], energy: text }, pinned: column, problem: undefined };
  if (!kcal) return edited;
  const other = column === 'train' ? 'rest' : 'train';
  const n = column === 'train' ? d.days.length : 7 - d.days.length;
  const avg = amount(d.base.energy);
  const row = { ...fields(macroGoals(kcal, d.ratios[column])), energy: text };
  // A column that covers all seven days sets the new average. If the user
  // has no daily target yet, use the suggested spread until both sides exist.
  const useSpread = !avg || n === 7;
  const spread = useSpread ? distribute({ energy: kcal, ratios: d.ratios[column] }, d.days.length).spread : 0;
  const opposite = useSpread
    ? kcal + (column === 'train' ? -spread : spread)
    : (avg * 7 - kcal * n) / (7 - n);
  const remaining = Math.round(opposite * 100) / 100;
  if (remaining <= 0 || remaining > 1000000) {
    return {
      ...edited,
      [column]: row,
      [other]: fields(EMPTY_GOALS),
      problem: 'Uz ovaj unos nema prostora za drugi cilj. Promeni kalorije ili prosek u „Svaki dan isto“.',
    };
  }
  return {
    ...edited,
    [column]: row,
    [other]: fields(macroGoals(remaining, d.ratios[other])),
  };
}

export function modifyDraft(d: Draft, patch: Partial<Pick<Draft, 'split' | 'days' | 'fluids'>>): Draft {
  const updated = { ...d, ...patch };
  if (patch.split === false && d.split && !d.problem) {
    const avg = average(amount(d.train.energy), amount(d.rest.energy), d.days.length);
    if (avg && avg !== amount(d.base.energy))
      return { ...updated, base: fields(macroGoals(avg, d.ratios[d.pinned ?? 'train'])) };
  }
  if (!updated.split || patch.fluids !== undefined || patch.split === d.split) return updated;
  if (d.pinned) return balance(updated, d.pinned, d[d.pinned].energy);
  return automatic(updated);
}

export function editDraft(d: Draft, column: 'base' | DayType, key: keyof Fields, text: string): Draft {
  if (column !== 'base' && key === 'energy') {
    // Establish the budget only when switching inputs, never on the first
    // digit of a new number in an initially empty plan.
    if (!amount(d.base.energy) && d.pinned && d.pinned !== column) {
      const energy = average(amount(d.train.energy), amount(d.rest.energy), d.days.length);
      if (energy) return balance({ ...d, base: fields(macroGoals(energy, d.ratios[column])) }, column, text);
    }
    return balance(d, column, text);
  }
  const row = { ...d[column], [key]: text };
  if (column === 'base') {
    const ratios = proportions(row, d.ratios.train);
    return {
      ...d,
      base: row,
      ratios: { train: ratios, rest: ratios },
      pinned: undefined,
      problem: undefined,
    };
  }
  return { ...d, [column]: row, ratios: { ...d.ratios, [column]: proportions(row, d.ratios[column]) } };
}

export function readDraft(d: Draft): Plan {
  if (d.split && d.problem) throw new Error(d.problem);
  const fluids = decimal(d.fluids, 'Sve tečnosti');
  const parse = (v: Fields): Goals => ({
    energy: decimal(v.energy, labels.energy),
    protein: decimal(v.protein, labels.protein),
    carbs: decimal(v.carbs, labels.carbs),
    fat: decimal(v.fat, labels.fat),
    fluids,
  });
  const train = parse(d.split ? d.train : d.base);
  const rest = parse(d.split ? d.rest : d.base);
  return {
    split: d.split,
    ...(d.split ? { balanceBy: d.pinned ?? ('average' as const) } : {}),
    days: d.days,
    train,
    rest,
    base: train,
  };
}
