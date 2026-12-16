import type { AIState, UserAIContext } from './models';
// Account data is loaded only from the local journal or the authenticated owner's database.
export function initialUserContext(): UserAIContext {
  return {
    revision: 1, sport: '', age: null, age_as_of: '', height_cm: null, training_days: null,
    steps_min: null, steps_max: null, target_weight_kg: null, target_date: null,
    reference_start_weight_kg: null, preferences: '', aliases: [],
    tracked_nutrients: ['protein', 'carbohydrates', 'fat', 'potassium', 'sodium', 'magnesium'],
    supplement: { name: '', tablets_per_day: 0, label_verified: false, potassium_mg: null, magnesium_mg: null, calcium_mg: null },
    verified_labels: [],
  };
}
export function initialAIState(): AIState { return { revision: 0, ownerId: null, profile: initialUserContext(), turns: [], memories: [], insights: [] }; }
