import type { ConsumptionEntry, Snapshot } from './models';
import { localDate, shiftDay } from './summary';

// Synthetic design fixtures. These are not the owner's measurements, targets or food facts.
export const DEMO_GOALS = { energy: 2400, protein: 150, carbs: 300, fat: 66, fluids: 2700, weight: 72 };
export function demoSnapshot(day = localDate()): Snapshot {
  const base: ConsumptionEntry = {
    id: 'demo-food', local_date: day, occurred_at: `${day}T10:00:00Z`, title: 'Primer dnevnog unosa',
    item_kind: 'food', energy_kcal: 1793, protein_g: 139, carbs_g: 253, fat_g: 24,
    fluid_ml: 0, plain_water_ml: 0, confirmed_intake: 1, deleted_at: null,
  };
  return {
    consumption: [base,
      { ...base, id: 'demo-drink', title: 'Primer napitka', item_kind: 'beverage', energy_kcal: 120, protein_g: 8, carbs_g: 16, fat_g: 2, fluid_ml: 400 },
      { ...base, id: 'demo-water', title: 'Primer vode', item_kind: 'beverage', energy_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fluid_ml: 1800, plain_water_ml: 1800 },
    ],
    weights: [74.2, 74.1, 74.3, 73.9, 73.8, 73.7, 73.4].map((weight_kg, i) => {
      const date = shiftDay(day, i - 6);
      return { id: `demo-weight-${i}`, local_date: date, measured_at: `${date}T06:30:00Z`, period: 'morning', weight_kg, deleted_at: null };
    }),
    testSavedAt: null,
  };
}
export function testEntries(now = new Date()): Snapshot {
  const day = localDate(now);
  return {
    consumption: [{
      id: 'test-drink', local_date: day, occurred_at: now.toISOString(), title: 'Test napitak (izmišljene vrednosti)',
      item_kind: 'beverage', energy_kcal: 120, protein_g: 8, carbs_g: 16, fat_g: 2, fluid_ml: 250, plain_water_ml: 0,
      confirmed_intake: 1, deleted_at: null,
    }],
    weights: [{ id: 'test-night', local_date: day, measured_at: now.toISOString(), period: 'night', weight_kg: 99, deleted_at: null }],
    testSavedAt: now.toISOString(),
  };
}
