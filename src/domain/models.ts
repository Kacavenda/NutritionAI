export type WeightPeriod = 'morning' | 'night' | 'unknown';
export type ThemePreference = 'system' | 'light' | 'dark';
export interface WeightEntry {
  id: string;
  local_date: string;
  measured_at: string;
  period: WeightPeriod;
  weight_kg: number;
  deleted_at: string | null;
}
export interface ConsumptionEntry {
  id: string;
  local_date: string;
  occurred_at: string;
  title: string;
  item_kind: 'food' | 'beverage' | 'supplement';
  energy_kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fluid_ml: number;
  plain_water_ml: number;
  confirmed_intake: number;
  deleted_at: string | null;
}
export interface Snapshot {
  consumption: ConsumptionEntry[];
  weights: WeightEntry[];
  testSavedAt: string | null;
}
export interface NutritionRepository {
  initialize(): Promise<void>;
  read(): Promise<Snapshot>;
  saveTest(): Promise<void>;
  removeTest(): Promise<void>;
  getTheme(): Promise<ThemePreference>;
  setTheme(value: ThemePreference): Promise<void>;
}
