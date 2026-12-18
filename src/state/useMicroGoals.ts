import { useGoalPlan } from './useGoalPlan';
import { useMemo } from 'react';
import { useApp } from './AppProvider';
import { useTraining } from '../training/TrainingProvider';
import { localDate, morningSummary } from '../domain/summary';
import { dailyGoal } from '../domain/microGoals';
import type { NutrientName } from '../domain/nutrientNames';

export function useMicroGoals(day = localDate()) {
  const { goals } = useGoalPlan()(day);
  const { data, mode, personal } = useApp();
  const {
    data: { microGoals },
  } = useTraining();
  const profile = mode === 'personal' ? personal.ai.profile : null;
  const age = profile?.age ?? null;
  const heightCm = profile?.height_cm ?? null;
  return useMemo(() => {
    const morningKg = morningSummary(data.weights, day).latest?.weight_kg ?? null;
    const inputs = { macros: goals, morningKg, age, heightCm, overrides: microGoals };
    return (name: NutrientName) => dailyGoal(name, inputs);
  }, [data.weights, goals, age, heightCm, microGoals, day]);
}
