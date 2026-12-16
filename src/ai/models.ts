import type { AIResponse, Action, FoodPayload, NutrientValues } from '../../supabase/functions/_shared/contracts';
import type { WeightEntry } from '../domain/models';
export type { AIResponse, Action, FoodPayload, NutrientValues };
export type { AIRequest } from '../../supabase/functions/_shared/contracts';
export interface AIMetadata {
  source_type: FoodPayload['source_type']; is_estimated: boolean; confidence: number | null;
  source_id: string | null; source_url: string | null; preparation: FoodPayload['preparation'];
  potassium_mg: number | null; sodium_mg: number | null; magnesium_mg: number | null;
  original_text: string; action_id: string;
}
export interface LocalWeight extends WeightEntry { local_revision: number; original_text: string; updated_at: string; created_at: string; server_revision: number | null; dirty: number }
export interface Symptom { id: string; local_date: string; category: string; original_text: string; created_at: string; updated_at: string; deleted_at: string | null; local_revision: number; server_revision: number | null; dirty: number }
export interface UserAIContext {
  revision: number; sport: string; age: number | null; age_as_of: string; height_cm: number | null;
  training_days: number | null; steps_min: number | null; steps_max: number | null;
  target_weight_kg: number | null; target_date: string | null; reference_start_weight_kg: number | null;
  preferences: string; tracked_nutrients: string[];
  aliases: { id: string; name: string; ingredients: { title: string; quantity: number; unit: 'g' | 'ml' | 'portion' }[] }[];
  supplement: { name: string; tablets_per_day: number; label_verified: boolean; potassium_mg: number | null; magnesium_mg: number | null; calcium_mg: number | null };
  verified_labels: { id: string; title: string; unit: 'g' | 'ml'; per_100: NutrientValues; evidence: string }[];
}
export interface ActionReceipt {
  id: string; action: Action; timestamp: string; requiresConfirmation: boolean;
  status: 'pending' | 'applied' | 'rejected' | 'undone';
  changes: { entity: 'consumption' | 'weight' | 'symptom' | 'goals' | 'profile' | 'memory'; id: string; before: unknown; after: unknown }[];
  previewChanges?: ActionReceipt['changes'];
}
export interface ChatTurn {
  id: string; userText: string; createdAt: string; status: 'sending' | 'failed' | 'complete'; error: string | null;
  response: AIResponse | null; receipts: ActionReceipt[];
}
export interface Insight { id: string; priority: 'low' | 'high'; text: string; createdAt: string; status: 'unread' | 'read' | 'dismissed'; bubbleShown: boolean }
export interface AIState {
  revision: number; ownerId: string | null; profile: UserAIContext; turns: ChatTurn[];
  memories: { id: string; text: string; evidence: string; confirmed_at: string }[];
  insights: Insight[];
}
export type AICommand =
  | { type:'measurement'; id:string; date:string; kg:number; period:'morning'|'night'; now:string }
  | { type: 'start_turn'; id: string; text: string; now: string }
  | { type: 'fail_turn'; id: string; error: string }
  | { type: 'receive'; id: string; response: AIResponse; now: string; ids: string[] }
  | { type: 'resolve'; turnId: string; actionId: string; decision: 'confirm' | 'reject' | 'undo'; now: string }
  | { type: 'profile'; profile: UserAIContext }
  | { type: 'insight'; id: string; status?: Insight['status']; bubbleShown?: boolean }
  | { type: 'bind_owner'; id: string };
