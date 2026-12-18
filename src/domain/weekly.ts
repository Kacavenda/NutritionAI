import type { Goals } from './journal';
import type { ConsumptionEntry } from './models';
import type { Dose } from './supplements';
import { dailySummary, weekDates } from './summary';

export const trackedMacros = ['energy', 'protein', 'carbs', 'fat'] as const;
export function weeklyReport(
  entries: ConsumptionEntry[],
  doses: Dose[] | undefined,
  finished: string[] = [],
  resolve: (date: string) => { goals: Goals; type: string | null },
  selected: string,
  key: (typeof trackedMacros)[number],
  today: string,
) {
  const days = weekDates(selected).map((day) => {
    const summary = dailySummary(entries, day, doses);
    const { goals, type } = resolve(day);
    const goal = goals[key];
    const total = summary[key];
    const closed = finished.includes(day);
    // A confirmed entry can be compared with its goal before the user closes the day.
    const actual = day <= today && summary.count && !total.missing ? total.known : null;
    const delta = actual !== null && goal !== null ? actual - goal : null;
    const reason =
      day > today
        ? 'Budući dan'
        : !summary.count
          ? 'Nema unosa'
          : total.missing
            ? 'Nepotpuni podaci'
            : goal === null
              ? 'Cilj nije postavljen'
              : !closed
                ? 'Dan je otvoren · van proseka'
                : null;
    return { day, goal, type, actual, delta, reason, summary, included: closed && delta !== null };
  });
  const included = days.filter((d) => d.included);
  const total = included.reduce((sum, d) => sum + d.delta!, 0);
  return {
    days,
    count: included.length,
    total: included.length ? total : null,
    average: included.length ? total / included.length : null,
  };
}
