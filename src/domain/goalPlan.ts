import { type Goals, type JournalState, validateGoals } from './journal';
import { localDate } from './summary';

export type DayType = 'train' | 'rest';
export interface Plan {
  split: boolean;
  balanceBy?: DayType | 'average';
  days: number[]; // Monday = 0, Sunday = 6
  base: Goals;
  train: Goals;
  rest: Goals;
}
export type GoalBook = {
  versions: (Plan & { from: string })[];
  overrides: Record<string, DayType>;
};
type State = Pick<JournalState, 'goals' | 'goalBook'>;
export type GoalEdit = { expected: string } & ({ plan: Plan } | { day: string; choice: DayType | 'auto' });

export function goalRevision({ goals, goalBook }: State) {
  return JSON.stringify([goals, goalBook]);
}
export function simplePlan(goals: Goals): Plan {
  return { split: false, days: [], base: goals, train: goals, rest: goals };
}
export function planAt({ goals, goalBook }: State, day: string): Plan {
  const list = goalBook?.versions;
  if (list) for (let i = list.length - 1; i >= 0; i--) if (list[i].from <= day) return list[i];
  return simplePlan(goals);
}
export function resolveDay(state: State, day: string, workout: boolean) {
  const plan = planAt(state, day);
  const override = plan.split ? state.goalBook?.overrides[day] : undefined;
  const weekday = (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const automatic: DayType = workout || plan.days.includes(weekday) ? 'train' : 'rest';
  const type = plan.split ? (override ?? automatic) : null;
  return { goals: type ? plan[type] : plan.base, type, override, automatic, workout, plan };
}

export function average(train: number | null, rest: number | null, count: number) {
  if (count === 7) return train;
  if (!count) return rest;
  if (train === null || rest === null) return null;
  return Math.round(((train * count + rest * (7 - count)) * 10) / 7) / 10;
}
// The existing sync format has one daily goal. Keep the weekly average compatible.
export function summaryGoals(plan: Plan): Goals {
  if (!plan.split) return plan.base;
  const value = (key: keyof Goals) => average(plan.train[key], plan.rest[key], plan.days.length);
  return {
    energy: value('energy'),
    protein: value('protein'),
    carbs: value('carbs'),
    fat: value('fat'),
    fluids: plan.base.fluids,
  };
}
function version(state: State, plan: Plan, today: string): GoalBook {
  const old = state.goalBook?.versions ?? [{ ...simplePlan(state.goals), from: '1900-01-01' }];
  const overrides = { ...state.goalBook?.overrides };
  if (!plan.split) {
    for (const date of Object.keys(overrides)) if (date >= today) delete overrides[date];
  }
  return { versions: [...old.filter((v) => v.from < today), { ...plan, from: today }], overrides };
}
// A confirmed change from an older client can only represent a single goal.
export function reconcileGoals(before: State, after: State) {
  if (
    before.goalBook &&
    (Object.keys(before.goals) as (keyof Goals)[]).some((k) => before.goals[k] !== after.goals[k])
  ) {
    after.goalBook = version(before, simplePlan(after.goals), localDate());
  }
}
export function editGoals(state: State, change: Goals | GoalEdit, today = localDate()): State {
  const edit = 'expected' in change;
  if (edit && change.expected !== goalRevision(state))
    throw new Error('Ciljevi su u međuvremenu promenjeni. Ponovo otvori ekran.');
  if (edit && 'day' in change) {
    if (!state.goalBook || !planAt(state, change.day).split)
      throw new Error('Ovaj datum nema podeljene ciljeve.');
    const overrides = { ...state.goalBook.overrides };
    if (change.choice === 'auto') delete overrides[change.day];
    else overrides[change.day] = change.choice;
    return { goals: state.goals, goalBook: { ...state.goalBook, overrides } };
  }
  const plan = edit ? change.plan : simplePlan(change);
  validateGoals(plan.base);
  if (!edit && !state.goalBook) return { goals: plan.base };
  if (plan.split) {
    validateGoals(plan.train);
    validateGoals(plan.rest);
  }
  if (
    plan.days.some((i) => !Number.isInteger(i) || i < 0 || i > 6) ||
    new Set(plan.days).size !== plan.days.length
  )
    throw new Error('Proveri dane treninga.');
  const goals = summaryGoals(plan);
  validateGoals(goals);
  return { goals, goalBook: version(state, { ...plan, base: goals }, today) };
}
