import { z } from 'zod/v4';

export const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max: number) => z.string().min(1).max(max);
const amount = z.number().min(0).max(100_000).nullable();
export const nutrientsSchema = z.object({ energy_kcal: amount, protein_g: amount, carbs_g: amount, fat_g: amount, potassium_mg: amount, sodium_mg: amount, magnesium_mg: amount }).strict();
export const goalsSchema = z.object({ energy: z.number().positive().max(20_000).nullable(), protein: z.number().positive().max(2000).nullable(), carbs: z.number().positive().max(4000).nullable(), fat: z.number().positive().max(2000).nullable(), fluids: z.number().positive().max(20_000).nullable() }).strict();
export const foodSchema = z.object({
  title: text(120), date: daySchema, quantity: z.number().positive().max(20_000), unit: z.enum(['g', 'ml', 'portion']),
  meal: z.string().max(60).nullable(), plain_water: z.boolean(), nutrients: nutrientsSchema,
  source_type: z.enum(['verified_saved_label', 'verified_new_label', 'food_database', 'ai_estimate']),
  source_id: z.string().max(120).nullable(), source_url: z.string().max(500).nullable(), confidence: z.number().min(0).max(1).nullable(),
  quantity_source: z.enum(['explicit', 'saved_alias', 'estimated_after_unknown']),
  evidence: text(500), preparation: z.enum(['raw', 'cooked', 'not_applicable', 'unknown']),
}).strict();
export const weightSchema = z.object({ date: daySchema, weight_kg: z.number().min(20).max(500), period: z.enum(['morning', 'night', 'unknown']), evidence: text(500) }).strict();
export const symptomSchema = z.object({ date: daySchema, category: z.enum(['bloating', 'stomach_discomfort', 'fatigue', 'poor_sleep', 'appetite', 'digestion', 'other']), original_text: text(1500) }).strict();
export const labelSchema = z.object({ id: text(120), title: text(120), unit: z.enum(['g', 'ml']), per_100: nutrientsSchema, evidence: text(1500) }).strict();
const revision = z.number().int().nonnegative();
const target = { target_id: z.string().uuid(), expected_revision: revision };
const payloads = {
  add_food: foodSchema,
  add_beverage: foodSchema,
  add_weight: weightSchema,
  add_symptom: symptomSchema,
  propose_delete: z.object({ ...target, entity: z.enum(['consumption', 'weight', 'symptom']) }).strict(),
  propose_edit: z.object({ ...target, kind: z.enum(['food', 'beverage']), replacement: foodSchema }).strict(),
  propose_goals: goalsSchema,
  propose_profile: z.object({ target_weight_kg: z.number().min(20).max(500).nullable(), target_date: daySchema.nullable(), preference: z.string().max(500).nullable() }).strict(),
  propose_memory: z.object({ text: text(1000), evidence: text(1000) }).strict(),
  propose_label: labelSchema,
};
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('add_food'), payload: payloads.add_food }).strict(),
  z.object({ type: z.literal('add_beverage'), payload: payloads.add_beverage }).strict(),
  z.object({ type: z.literal('add_weight'), payload: payloads.add_weight }).strict(),
  z.object({ type: z.literal('add_symptom'), payload: payloads.add_symptom }).strict(),
  z.object({ type: z.literal('propose_delete'), payload: payloads.propose_delete }).strict(),
  z.object({ type: z.literal('propose_edit'), payload: payloads.propose_edit }).strict(),
  z.object({ type: z.literal('propose_goals'), payload: payloads.propose_goals }).strict(),
  z.object({ type: z.literal('propose_profile'), payload: payloads.propose_profile }).strict(),
  z.object({ type: z.literal('propose_memory'), payload: payloads.propose_memory }).strict(),
  z.object({ type: z.literal('propose_label'), payload: payloads.propose_label }).strict(),
]);
export const replySchema = z.object({
  message: text(5000), recommendation: z.string().max(1500), recommendation_basis: z.enum(['personal_history', 'current_context', 'general', 'web', 'insufficient_data']),
  actions: z.array(actionSchema).max(8),
  clarification: z.object({ kind: z.enum(['quantity', 'preparation', 'weight_period', 'other']), question: text(500) }).strict().nullable(),
  proactiveInsight: z.object({ priority: z.enum(['low', 'high']), text: text(300), evidence_ids: z.array(z.string().max(120)).max(8) }).strict().nullable(),
  research: z.object({ query: text(250), reason: z.enum(['current_information', 'insufficient_personal_evidence']) }).strict().nullable(),
}).strict();
export type Action = z.infer<typeof actionSchema>;
export type FoodPayload = z.infer<typeof foodSchema>;
export type Reply = z.infer<typeof replySchema>;
export type NutrientValues = z.infer<typeof nutrientsSchema>;
export const sourceSchema = z.object({ title: text(300), url: z.string().url().max(1000) }).strict();
export const responseSchema = z.object({ requestId: z.string().uuid(), reply: replySchema, sources: z.array(sourceSchema).max(12), webUsed: z.boolean() }).strict();
export type AIResponse = z.infer<typeof responseSchema>;
export const requestSchema = z.object({
  requestId: z.string().uuid(), message: text(2000),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: text(6000) }).strict()).max(16),
  context: z.record(z.string(), z.unknown()),
}).strict();
export type AIRequest = z.infer<typeof requestSchema>;
export const structuredReplyFormat = { type: 'json_schema', name: 'nutrition_assistant', strict: true, schema: z.toJSONSchema(replySchema, { target: 'draft-7' }) };
