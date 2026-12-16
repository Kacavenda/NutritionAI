import { asksForHydration } from '../../../supabase/functions/_shared/hydrationQuestion';
import type { JournalState } from '../../domain/journal';
import { dailySummary, localDate, morningSummary, shiftDay } from '../../domain/summary';
import type { AIRequest } from '../models';
import type { WeightEntry } from '../../domain/models';
const weightContext = (row: WeightEntry) => ({ id: row.id, local_date: row.local_date, period: row.period, weight_kg: row.weight_kg, ...('local_revision' in row ? { local_revision: row.local_revision } : {}) });

export function buildAIContext(state: JournalState, message: string, now = new Date()): Record<string, unknown> {
  const today = localDate(now); const since = shiftDay(today, -13);
  const words = message.toLocaleLowerCase().split(/\s+/).filter((word) => word.length > 3);
  const match = (text: string) => words.some((word) => text.toLocaleLowerCase().includes(word));
  const recent = state.entries.filter((row) => !row.deleted_at && row.confirmed_intake === 1 && row.local_date >= since && row.local_date <= today);
  const selected = [...recent].sort((a, b) => Number(b.local_date === today) - Number(a.local_date === today) || Number(match(b.title)) - Number(match(a.title)) || b.local_date.localeCompare(a.local_date)).slice(0, 70);
  const morning = morningSummary(state.weights, today);
  const profile = state.ai.profile;
  const context = {
    timezone: 'Europe/Belgrade', today, coverage: { from: since, to: today, totalRecentEntries: recent.length, includedEntries: selected.length, truncated: recent.length > selected.length, warning: 'Unlogged food is unknown. Absence of records does not prove no intake.' },
    profile: { ...profile, aliases: profile.aliases.filter((row) => match(row.name) || /jed|obrok|meal|eat|hrana|food/i.test(message)).slice(0, 10), verified_labels: profile.verified_labels.filter((row) => match(row.title)).slice(0, 20) },
    goals: state.goals, todayTotals: dailySummary(state.entries, today),
    recentDayTotals: Array.from({ length: 7 }, (_, i) => { const day = shiftDay(today, -i); return { day, ...dailySummary(state.entries, day) }; }),
    consumption: selected.map((row) => ({ id: row.id, local_revision: row.local_revision, local_date: row.local_date, title: row.title, item_kind: row.item_kind, quantity: row.quantity, unit: row.unit, energy_kcal: row.energy_kcal, protein_g: row.protein_g, carbs_g: row.carbs_g, fat_g: row.fat_g, fluid_ml: row.fluid_ml, plain_water_ml: row.plain_water_ml, source: row.source, meal_label: row.meal_label, source_type: row.ai_metadata?.source_type ?? (row.source === 'label' ? 'user_transcribed_unverified_label' : row.source), potassium_mg: row.ai_metadata?.potassium_mg ?? null, sodium_mg: row.ai_metadata?.sodium_mg ?? null, magnesium_mg: row.ai_metadata?.magnesium_mg ?? null })),
    latestMorningWeight: morning.latest ? weightContext(morning.latest) : null, recentMorningTrend: morning.week.map(weightContext),
    recentWeights: state.weights.filter((row) => !row.deleted_at && row.local_date >= since && row.local_date <= today).slice(-20).map(weightContext),
    recentSymptoms: state.symptoms.filter((row) => !row.deleted_at && row.local_date >= since && row.local_date <= today).slice(-20).map(({ id, local_revision, local_date, category, original_text }) => ({ id, local_revision, local_date, category, original_text })),
    confirmedPatterns: state.ai.memories.slice(-12).map(({ id, text }) => ({ id, text })),
    limitations: ['No ChatGPT account memory access', 'No current food database integration: unsourced nutrition is an AI estimate', 'Unverified supplement amounts are unknown', 'Only explicitly recorded morning measurements contribute to trends'],
  };
  // Bound pathological long notes/labels as well as row counts. Keep current totals
  // and profile intact; omitted raw records are explicitly disclosed.
  const trim = [context.consumption, context.profile.verified_labels, context.recentSymptoms, context.confirmedPatterns, context.profile.aliases, context.recentWeights];
  while (JSON.stringify(context).length > 50_000) {
    const list = trim.find((rows) => rows.length > 0);
    if (!list) break;
    list.pop(); context.coverage.truncated = true;
  }
  context.coverage.includedEntries = context.consumption.length;
  return context;
}
export function buildRequest(state: JournalState, id: string, message: string, now = new Date()): AIRequest {
  if (asksForHydration(message)) return { requestId: id, message, context: {}, history: [] };
  const turns = state.ai.turns.filter((row) => row.id !== id && row.status === 'complete').slice(-8);
  return { requestId: id, message, context: buildAIContext(state, message, now), history: turns.flatMap((turn) => [
    { role: 'user' as const, content: turn.userText },
    { role: 'assistant' as const, content: JSON.stringify({ message: turn.response?.reply.message.slice(0, 1000), clarification: turn.response?.reply.clarification, actions: turn.receipts.map((row) => ({ id: row.id, type: row.action.type, status: row.status })) }) },
  ]) };
}
