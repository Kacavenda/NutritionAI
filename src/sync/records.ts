import { reconcileGoals } from '../domain/goalPlan';
import { z } from 'zod/v4';
import { actionSchema, daySchema, foodSchema, responseSchema, symptomSchema } from '../../supabase/functions/_shared/contracts';
import { profileSchema } from '../ai/profileSchema';
import { initialUserContext } from '../ai/initialContext';
import { EMPTY_GOALS, type JournalState, validateEntry } from '../domain/journal';

const uuid = z.string().uuid();
const stamp = z.string().datetime({ offset: true });
const version = z.number().int().positive();
const qty = z.number().nonnegative().nullable();
const macros = { energy_kcal: qty, protein_g: qty, carbs_g: qty, fat_g: qty };
const common = {
  id: uuid, local_date: daySchema, created_at: stamp, updated_at: stamp, deleted_at: stamp.nullable(),
  local_revision: version, server_revision: version.nullable(), dirty: z.number().int(),
};
const food = z.strictObject({
  ...common, ...macros, occurred_at: stamp, title: z.string().min(1).max(120),
  item_kind: z.enum(['food','beverage','supplement']), quantity: z.number().positive(),
  unit: z.enum(['g','ml','portion']), basis: z.enum(['100','portion']), source: z.enum(['label','estimate','water']),
  input_values: z.strictObject(macros), meal_label: z.string().nullable(), time_precision: z.literal('day'),
  fluid_ml: z.number().nonnegative(), plain_water_ml: z.number().nonnegative(),
  confirmed_intake: z.union([z.literal(0),z.literal(1)]),
  ai_metadata: z.strictObject({
    source_type: foodSchema.shape.source_type, is_estimated: z.boolean(), confidence: qty,
    source_id: z.string().nullable(), source_url: z.string().nullable(), preparation: foodSchema.shape.preparation,
    potassium_mg: qty, sodium_mg: qty, magnesium_mg: qty, original_text: z.string(), action_id: uuid,
  }).nullish(),
});
const weight = z.strictObject({ ...common, measured_at: stamp, period: z.enum(['morning','night','unknown']),
  weight_kg: z.number().positive().lt(500), original_text: z.string() });
const symptom = z.strictObject({ ...common, category: symptomSchema.shape.category, original_text: z.string() });
const target = z.number().positive().max(1000000).nullable();
const goals = z.strictObject({ energy: target, protein: target, carbs: target, fat: target, fluids: target });
const memory = z.strictObject({ id: uuid, text: z.string(), evidence: z.string(), confirmed_at: stamp });
const insight = z.strictObject({ id: uuid, priority: z.enum(['low','high']), text: z.string(), createdAt: stamp,
  status: z.enum(['unread','read','dismissed']), bubbleShown: z.boolean() });
const change = z.strictObject({ entity: z.enum(['consumption','weight','symptom','goals','profile','memory']),
  id: z.string(), before: z.unknown(), after: z.unknown() }).superRefine((c, ctx) => {
  const schema = { consumption: food, weight, symptom, goals, profile: profileSchema, memory }[c.entity];
  for (const value of [c.before, c.after]) {
    if (value !== null && !schema.safeParse(value).success) ctx.addIssue({ code:'custom', message:'Invalid receipt' });
  }
});
const turn = z.strictObject({ id: uuid, userText: z.string(), createdAt: stamp,
  status: z.enum(['sending','failed','complete']), error: z.string().nullable(), response: responseSchema.nullable(),
  receipts: z.array(z.strictObject({ id: uuid, action: actionSchema, timestamp: stamp, requiresConfirmation: z.boolean(),
    status: z.enum(['pending','applied','rejected','undone']), changes: z.array(change), previewChanges: z.array(change).optional() })) });

const schemas = { food, weight, symptom, goals, profile: profileSchema, turn,
  memory: z.union([memory, z.strictObject({ id: uuid, removed: z.literal(true) })]), insight };
export type Kind = keyof typeof schemas;
export type Item = { kind: Kind; item_id: string; body: Record<string, unknown> };
export type Row = Item & { rev: number };
export type Checkpoint = { owner: string; cursor: number; rows: Record<string, Row> };
export const keyOf = (r: Pick<Item,'kind'|'item_id'>) => r.kind + '/' + r.item_id;
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    return Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]]));
  });
}

export function parseRow(raw: unknown): Row {
  const { kind, item_id, body, rev } = z.strictObject({
    kind: z.enum(['food','weight','symptom','profile','goals','turn','memory','insight']),
    item_id: z.string(), body: z.record(z.string(),z.unknown()), rev: version,
  }).parse(raw);
  const parsed = schemas[kind].parse(body);
  if ((kind === 'goals' || kind === 'profile') ? item_id !== 'current' : item_id !== body.id) throw new Error('Invalid identity');
  if (kind === 'food') validateEntry(food.parse(body));
  return { kind, item_id, body: parsed, rev };
}

export function journalItems(state: JournalState, saved: Checkpoint) {
  const items = new Map<string, Item>();
  const put = (kind: Kind, body: object, item_id = 'current') => {
    const item = { kind, item_id, body: body as Record<string, unknown> };
    items.set(keyOf(item), item);
  };
  for (const row of state.entries) put('food', row, row.id);
  for (const row of state.weights) put('weight', row, row.id);
  for (const row of state.symptoms) put('symptom', row, row.id);
  for (const row of state.ai.turns) put('turn', row, row.id);
  for (const row of state.ai.memories) put('memory', row, row.id);
  for (const row of state.ai.insights) put('insight', row, row.id);
  if (saved.rows['goals/current'] || canonical(state.goals) !== canonical(EMPTY_GOALS)) put('goals', state.goals);
  if (saved.rows['profile/current'] || canonical(state.ai.profile) !== canonical(initialUserContext())) put('profile',state.ai.profile);
  for (const row of Object.values(saved.rows)) {
    if (row.kind === 'memory' && !items.has(keyOf(row))) put('memory', { id: row.item_id, removed: true }, row.item_id);
  }
  return items;
}

export function materialize(current: JournalState, rows: Record<string,Row>): JournalState {
  const next: JournalState = { ...current, entries: [], weights: [], symptoms: [],
    ai: { ...current.ai, turns: [], memories: [], insights: [] } };
  for (const { kind, body } of Object.values(rows)) {
    switch (kind) {
      case 'food': next.entries.push(food.parse(body)); break;
      case 'weight': next.weights.push(weight.parse(body)); break;
      case 'symptom': next.symptoms.push(symptom.parse(body)); break;
      case 'goals': next.goals = goals.parse(body); break;
      case 'profile': next.ai.profile = profileSchema.parse(body); break;
      case 'turn': next.ai.turns.push(turn.parse(body)); break;
      case 'memory': if (!body.removed) next.ai.memories.push(memory.parse(body)); break;
      case 'insight': next.ai.insights.push(insight.parse(body)); break;
    }
  }
  next.ai.turns.sort((a,b) => a.createdAt.localeCompare(b.createdAt));
  next.ai.insights.sort((a,b) => a.createdAt.localeCompare(b.createdAt));
  next.ai.memories.sort((a,b) => a.confirmed_at.localeCompare(b.confirmed_at));
  reconcileGoals(current, next);
  return next;
}
