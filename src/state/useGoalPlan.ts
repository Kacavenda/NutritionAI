import { useMemo } from 'react';
import { resolveDay } from '../domain/goalPlan';
import { useTraining } from '../training/TrainingProvider';
import { useApp } from './AppProvider';

export function useGoalPlan() {
  const { goals, personal, mode } = useApp();
  const {
    data: { active, held, history },
  } = useTraining();
  const book = mode === 'personal' ? personal.goalBook : undefined;
  return useMemo(() => {
    const dates = new Set([...history, ...(held ?? [])].map((session) => session.day));
    if (active) dates.add(active.day);
    return (day: string) => resolveDay({ goals, goalBook: book }, day, dates.has(day));
  }, [goals, book, active, history, held]);
}
