import { z } from 'zod/v4';
import { labelSchema } from '../../supabase/functions/_shared/contracts';
const calendarDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((day) => { const date = new Date(`${day}T12:00:00Z`); return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day; });
export const profileSchema = z.object({
  revision: z.number().int().positive(), sport: z.string().max(500), age: z.number().int().min(18).max(120).nullable(), age_as_of: z.string(),
  height_cm: z.number().min(80).max(250).nullable(), training_days: z.number().min(0).max(7).nullable(), steps_min: z.number().min(0).max(100_000).nullable(), steps_max: z.number().min(0).max(100_000).nullable(),
  target_weight_kg: z.number().min(20).max(500).nullable(), target_date: calendarDay.nullable(), reference_start_weight_kg: z.number().min(20).max(500).nullable(),
  preferences: z.string().max(1500), tracked_nutrients: z.array(z.string().max(50)).max(20),
  aliases: z.array(z.object({ id: z.string().max(120), name: z.string().min(1).max(120), ingredients: z.array(z.object({ title: z.string().min(1).max(120), quantity: z.number().positive().max(20_000), unit: z.enum(['g', 'ml', 'portion']) }).strict()).min(1).max(12) }).strict()).max(20),
  supplement: z.object({ name: z.string().max(120), tablets_per_day: z.number().min(0).max(20), label_verified: z.boolean(), potassium_mg: z.number().nonnegative().nullable(), magnesium_mg: z.number().nonnegative().nullable(), calcium_mg: z.number().nonnegative().nullable() }).strict(),
  verified_labels: z.array(labelSchema).max(100),
}).strict();
