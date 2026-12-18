import type {MealPlan, PlanChange} from './mealPlan';
import type { GoalEdit, GoalBook } from './goalPlan';
import type { Checkpoint } from '../sync/records';
import type { ConsumptionEntry } from './models';
import { localDate, PROFILE_TIMEZONE } from './summary';
import type { AICommand, AIMetadata, AIState, LocalWeight, Symptom } from '../ai/models';

export type Nutrients = Pick<ConsumptionEntry, 'energy_kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>;
export type Goals = { energy: number | null; protein: number | null; carbs: number | null; fat: number | null; fluids: number | null };
export const EMPTY_GOALS: Goals = { energy: null, protein: null, carbs: null, fat: null, fluids: null };
export type DataMode = 'demo' | 'personal';
export interface JournalEntry extends ConsumptionEntry {
  ai_metadata?: AIMetadata | null;
  quantity: number;
  unit: 'g' | 'ml' | 'portion';
  basis: 'portion' | '100';
  source: 'label' | 'estimate' | 'water';
  input_values: Nutrients;
  meal_label: string | null;
  time_precision: 'day';
  created_at: string;
  updated_at: string;
  local_revision: number;
  server_revision: number | null;
  dirty: number;
}
export interface EntryDraft {
  title: string; date: string; kind: 'food' | 'beverage'; quantity: string;
  unit: JournalEntry['unit']; basis: JournalEntry['basis']; source: JournalEntry['source']; meal: string;
  energy: string; protein: string; carbs: string; fat: string;
}
export interface JournalState { plans?: MealPlan[]; goalBook?: GoalBook; entries: JournalEntry[]; goals: Goals; mode: DataMode; ai: AIState; weights: LocalWeight[]; symptoms: Symptom[] }
export interface JournalRepository {
  initialize(): Promise<void>;
  read(): Promise<JournalState>;
  syncSnapshot(): Promise<{ state: JournalState; checkpoint: Checkpoint | null }>;
  commitSync(expected: JournalState, checkpoint: Checkpoint | null, next: JournalState, saved: Checkpoint, signal: AbortSignal, partial?: boolean): Promise<void>;
  save(entry: JournalEntry, operationId: string, baseRevision: number): Promise<void>;
  saveMany(changes: { entry: JournalEntry; operationId: string; baseRevision: number }[], plan?: PlanChange): Promise<void>;
  setMode(mode: DataMode): Promise<void>;
  setGoals(goals: Goals | GoalEdit): Promise<void>;
  applyAI(command: AICommand): Promise<void>;
}
export function decimal(value: string, label: string, optional = true): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!normalized && optional) return null;
  if (!/^\d+(\.\d+)?$/.test(normalized)) throw new Error(`${label}: unesi ispravan broj, bez znaka minus.`);
  const result = Number(normalized);
  if (!Number.isFinite(result) || result > 1_000_000) throw new Error(`${label}: broj je prevelik.`);
  return result;
}
export function validDay(day: string, now = new Date()) {
  return validCalendarDay(day) && day <= localDate(now);
}
export function validCalendarDay(day: string) {
  const parsed = new Date(`${day}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day && day >= '1900-01-01';
}
// A date-only intake is stored at local noon, with explicit day precision. No intake time is inferred.
function dayTimestamp(day: string) {
  const noon = new Date(`${day}T12:00:00Z`);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: PROFILE_TIMEZONE, hour: '2-digit', hourCycle: 'h23' }).format(noon));
  return new Date(noon.getTime() - (hour - 12) * 3_600_000).toISOString();
}
export function draftFor(entry?: JournalEntry, date = localDate(), kind: EntryDraft['kind'] = 'food'): EntryDraft {
  return entry ? {
    title: entry.title, date: entry.local_date, kind: entry.item_kind === 'beverage' ? 'beverage' : 'food',
    quantity: String(entry.quantity), unit: entry.unit, basis: entry.basis, source: entry.source, meal: entry.meal_label ?? '',
    energy: entry.input_values.energy_kcal?.toString() ?? '', protein: entry.input_values.protein_g?.toString() ?? '',
    carbs: entry.input_values.carbs_g?.toString() ?? '', fat: entry.input_values.fat_g?.toString() ?? '',
  } : { title: '', date, kind, quantity: '', unit: kind === 'beverage' ? 'ml' : 'g', basis: 'portion', source: 'estimate', meal: '', energy: '', protein: '', carbs: '', fat: '' };
}
export function buildEntry(draft: EntryDraft, id: string, now = new Date(), previous?: JournalEntry): JournalEntry {
  if (!validDay(draft.date, now)) throw new Error('Datum mora biti važeći dan do danas, u obliku GGGG-MM-DD.');
  if (!draft.title.trim() || draft.title.trim().length > 120) throw new Error('Naziv treba da sadrži od 1 do 120 znakova.');
  if (draft.meal.trim().length > 60) throw new Error('Naziv obroka može imati najviše 60 znakova.');
  const quantity = decimal(draft.quantity, 'Količina', false)!;
  if (quantity <= 0) throw new Error('Količina mora biti veća od nule.');
  if (draft.kind === 'beverage' && draft.unit !== 'ml') throw new Error('Napitak se unosi u mililitrima.');
  if (draft.basis === '100' && draft.unit === 'portion') throw new Error('Za obračun na 100 izaberi grame ili mililitre.');
  if (draft.source === 'water' && draft.kind !== 'beverage') throw new Error('Voda mora biti napitak.');
  const water = draft.source === 'water';
  const input: Nutrients = water ? { energy_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 } : {
    energy_kcal: decimal(draft.energy, 'Kalorije'), protein_g: decimal(draft.protein, 'Proteini'),
    carbs_g: decimal(draft.carbs, 'Ugljeni hidrati'), fat_g: decimal(draft.fat, 'Masti'),
  };
  // "portion" means the entire entered amount, never multiply the supplied total again.
  const factor = draft.basis === '100' ? quantity / 100 : 1;
  const scale = (value: number | null) => value === null ? null : Math.round(value * factor * 1000) / 1000;
  const timestamp = now.toISOString();
  const entry: JournalEntry = {
    id, local_date: draft.date, occurred_at: previous?.local_date === draft.date ? previous.occurred_at : dayTimestamp(draft.date),
    title: draft.title.trim(), item_kind: draft.kind, quantity, unit: draft.unit, basis: draft.basis, source: draft.source,
    input_values: input, meal_label: draft.meal.trim() || null, time_precision: 'day',
    energy_kcal: scale(input.energy_kcal), protein_g: scale(input.protein_g), carbs_g: scale(input.carbs_g), fat_g: scale(input.fat_g),
    fluid_ml: draft.kind === 'beverage' ? quantity : 0, plain_water_ml: water ? quantity : 0,
    confirmed_intake: 1, deleted_at: null, created_at: previous?.created_at ?? timestamp, updated_at: timestamp,
    local_revision: (previous?.local_revision ?? 0) + 1, server_revision: previous?.server_revision ?? null, dirty: 1,
  };
  // The saved label contains totals for the original quantity. Keep the
  // preview, both quantity editors and persisted data on the same basis.
  if (previous?.ai_metadata && previous.title === entry.title && previous.unit === entry.unit &&
      previous.item_kind === entry.item_kind && previous.source === entry.source) {
    const meta = previous.ai_metadata;
    const adjust = (v: number | null) => v === null ? null : Math.round(v * quantity / previous.quantity * 1000) / 1000;
    entry.ai_metadata = {
      ...meta, potassium_mg: adjust(meta.potassium_mg), sodium_mg: adjust(meta.sodium_mg),
      magnesium_mg: adjust(meta.magnesium_mg),
    };
  }
  validateEntry(entry);
  return entry;
}
export function validateEntry(entry: JournalEntry) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(entry.id) || !validDay(entry.local_date) || !entry.title.trim() || entry.quantity <= 0 || !Number.isFinite(entry.quantity)) throw new Error('Neispravan unos.');
  for (const value of [entry.energy_kcal, entry.protein_g, entry.carbs_g, entry.fat_g, ...Object.values(entry.input_values)]) {
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 1_000_000)) throw new Error('Neispravna nutritivna vrednost.');
  }
  if (entry.item_kind === 'beverage' ? entry.fluid_ml !== entry.quantity || entry.unit !== 'ml' : entry.fluid_ml !== 0) throw new Error('Neispravna zapremina napitka.');
  if (entry.plain_water_ml !== (entry.source === 'water' ? entry.fluid_ml : 0)) throw new Error('Neispravna količina vode.');
}
export function validateGoals(goals: Goals) {
  for (const value of Object.values(goals)) if (value !== null && (!Number.isFinite(value) || value <= 0 || value > 1_000_000)) throw new Error('Ciljevi moraju biti pozitivni brojevi. Prazno polje znači bez cilja.');
}
export function checkRevision(previous: JournalEntry | undefined, entry: JournalEntry, baseRevision: number) {
  validateEntry(entry);
  if ((previous?.local_revision ?? 0) !== baseRevision || previous?.deleted_at || entry.local_revision !== baseRevision + 1) throw new Error('Unos je u međuvremenu promenjen. Ponovo otvori dnevnik.');
}
