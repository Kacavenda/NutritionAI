import { responseSchema } from '../../supabase/functions/_shared/contracts';
import { buildEntry, draftFor, validateGoals, validDay, type JournalEntry, type JournalState } from '../domain/journal';
import type { Action, ActionReceipt, AICommand, ChatTurn, FoodPayload, LocalWeight, Symptom } from './models';
import { profileSchema } from './profileSchema';
import { localDate } from '../domain/summary';
import { z } from 'zod/v4';

export function requiresConfirmation(action: Action, batchSize = 1) { return batchSize > 1 || action.type.startsWith('propose_'); }
// SQLite column decoding can change object key order without changing a record.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]));
  return value;
}
const same = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
function evidence(text: string, turn: ChatTurn, state: JournalState) {
  const userText = [...state.ai.turns.filter((row) => row.createdAt <= turn.createdAt).slice(-8).map((row) => row.userText), turn.userText];
  if (!userText.some((row) => row.toLocaleLowerCase().includes(text.toLocaleLowerCase()))) throw new Error('AI unos nema potvrdu u tvojoj poruci. Pojasni zahtev.');
}
function foodRow(payload: FoodPayload, kind: 'food' | 'beverage', id: string, turn: ChatTurn, state: JournalState, now: string, previous?: JournalEntry): JournalEntry {
  evidence(payload.evidence, turn, state);
  if (payload.quantity_source === 'explicit') {
    const values = payload.evidence.match(/\d+(?:[.,]\d+)?/g)?.map((n) => Number(n.replace(',', '.'))) ?? [];
    if (payload.unit === 'g' || payload.unit === 'ml') {
      for (const match of payload.evidence.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|kilograma?|l|litra|litre|litara)\b/gi)) {
        if ((payload.unit === 'g' && /^(kg|kilogram)/i.test(match[2])) || (payload.unit === 'ml' && /^l/i.test(match[2]))) values.push(Number(match[1].replace(',', '.')) * 1000);
      }
    }
    if (!values.includes(payload.quantity)) throw new Error('Količina nije jasna iz poruke. Napiši grame, mililitre ili broj porcija.');
  } else if (payload.quantity_source === 'saved_alias') {
    const alias = state.ai.profile.aliases.find((row) => row.id === payload.source_id);
    if (!alias || !alias.ingredients.some((item) => item.title === payload.title && item.quantity === payload.quantity && item.unit === payload.unit)) throw new Error('Količina ne odgovara sačuvanom obroku.');
  } else {
    const previousTurns = state.ai.turns.filter((row) => row.id !== turn.id && row.createdAt <= turn.createdAt);
    if (!previousTurns.slice(-3).some((row) => row.response?.reply.clarification?.kind === 'quantity') || !/ne znam|ne mogu.*procen|standardn.*porcij|proceni|don't know|do not know|estimate|not sure/i.test(turn.userText)) throw new Error('Pre procene količine potrebno je tvoje pojašnjenje.');
  }
  if (kind === 'beverage' && payload.unit !== 'ml') throw new Error('Za napitak je potrebna količina u ml.');
  if (payload.plain_water && (kind !== 'beverage' || !/^(obična |obicna |plain )?(voda|water)$/i.test(payload.title.trim()))) throw new Error('Obična voda nije jasno označena.');
  const label = state.ai.profile.verified_labels.find((row) => row.id === payload.source_id && row.unit === payload.unit);
  const verified = !!label && ['verified_saved_label', 'verified_new_label'].includes(payload.source_type);
  const nutrient = verified ? Object.fromEntries(Object.entries(label!.per_100).map(([key, value]) => [key, value === null ? null : value * payload.quantity / 100])) as typeof payload.nutrients : payload.nutrients;
  const input = (value: number | null) => value === null ? '' : String(value);
  const draft = { ...draftFor(previous, payload.date, kind), title: payload.title, date: payload.date, kind, quantity: String(payload.quantity), unit: payload.unit, basis: 'portion' as const, source: payload.plain_water ? 'water' as const : verified ? 'label' as const : 'estimate' as const, meal: payload.meal ?? '',
    energy: input(nutrient.energy_kcal), protein: input(nutrient.protein_g), carbs: input(nutrient.carbs_g), fat: input(nutrient.fat_g) };
  const result = buildEntry(draft, id, new Date(now), previous);
  result.ai_metadata = {
    source_type: verified ? 'verified_saved_label' : 'ai_estimate', is_estimated: !payload.plain_water && (!verified || payload.quantity_source === 'estimated_after_unknown'),
    confidence: verified || payload.plain_water ? 1 : payload.confidence, source_id: verified ? label!.id : null,
    source_url: null, preparation: payload.preparation, original_text: turn.userText, action_id: id,
    potassium_mg: verified ? nutrient.potassium_mg : null, sodium_mg: verified ? nutrient.sodium_mg : null, magnesium_mg: verified ? nutrient.magnesium_mg : null,
  };
  return result;
}
type Change = ActionReceipt['changes'][number];
function applyAction(action: Action, id: string, turn: ChatTurn, state: JournalState, now: string): Change[] {
  const changes: Change[] = [];
  const record = (entity: Change['entity'], rowId: string, before: unknown, after: unknown) => changes.push({ entity, id: rowId, before, after });
  switch (action.type) {
    case 'add_food': case 'add_beverage': {
      const row = foodRow(action.payload, action.type === 'add_food' ? 'food' : 'beverage', id, turn, state, now);
      state.entries.push(row); record('consumption', id, null, row); break;
    }
    case 'add_weight': {
      const p = action.payload; evidence(p.evidence, turn, state);
      if (!validDay(p.date, new Date(now))) throw new Error('Neispravan datum merenja.');
      if (p.period === 'morning' && !/jutr|morning/i.test(p.evidence)) throw new Error('Potvrdi da je merenje jutarnje.');
      if (p.period === 'night' && !/spavanj|uveče|uvece|večer|vecer|night|bed/i.test(p.evidence)) throw new Error('Potvrdi vreme merenja.');
      if (!(p.evidence.match(/\d+(?:[.,]\d+)?/g) ?? []).some((v) => Number(v.replace(',', '.')) === p.weight_kg)) throw new Error('Kilaža nije potvrđena u poruci.');
      const row: LocalWeight = { id, local_date: p.date, measured_at: `${p.date}T12:00:00.000Z`, period: p.period, weight_kg: p.weight_kg, deleted_at: null, local_revision: 1, original_text: turn.userText, updated_at: now, created_at: now, server_revision: null, dirty: 1 };
      state.weights.push(row); record('weight', id, null, row); break;
    }
    case 'add_symptom': {
      const p = action.payload; evidence(p.original_text, turn, state);
      if (!validDay(p.date, new Date(now))) throw new Error('Neispravan datum beleške.');
      const row: Symptom = { id, local_date: p.date, category: p.category, original_text: p.original_text, created_at: now, updated_at: now, deleted_at: null, local_revision: 1, server_revision: null, dirty: 1 };
      state.symptoms.push(row); record('symptom', id, null, row); break;
    }
    case 'propose_delete': {
      const p = action.payload;
      const list = p.entity === 'consumption' ? state.entries : p.entity === 'weight' ? state.weights : state.symptoms;
      const index = list.findIndex((row) => row.id === p.target_id && !row.deleted_at);
      if (index < 0 || list[index].local_revision !== p.expected_revision) throw new Error('Unos je promenjen ili obrisan. Zatraži novi predlog.');
      const before = list[index]; const after = { ...before, deleted_at: now, updated_at: now, local_revision: before.local_revision + 1, dirty: 1 };
      // Each list retains its original record shape; the common mutation changes only revision/tombstone fields.
      Object.assign(list[index] = { ...before }, after); record(p.entity, before.id, before, after); break;
    }
    case 'propose_edit': {
      const p = action.payload; const index = state.entries.findIndex((row) => row.id === p.target_id && !row.deleted_at);
      const before = state.entries[index];
      if (!before || before.local_revision !== p.expected_revision) throw new Error('Unos je promenjen. Zatraži novi predlog.');
      const after = foodRow(p.replacement, p.kind, before.id, turn, state, now, before);
      state.entries[index] = after; record('consumption', before.id, before, after); break;
    }
    case 'propose_goals': {
      validateGoals(action.payload); const before = state.goals; state.goals = action.payload; record('goals', 'goals', before, state.goals); break;
    }
    case 'propose_profile': {
      const before = state.ai.profile; const p = action.payload;
      state.ai.profile = { ...before, target_weight_kg: p.target_weight_kg ?? before.target_weight_kg, target_date: p.target_date ?? before.target_date, preferences: p.preference ?? before.preferences, revision: before.revision + 1 };
      profileSchema.parse(state.ai.profile);
      record('profile', 'profile', before, state.ai.profile); break;
    }
    case 'propose_memory': {
      const after = { id, text: action.payload.text, evidence: action.payload.evidence, confirmed_at: now };
      state.ai.memories.push(after); record('memory', id, null, after); break;
    }
    case 'propose_label': {
      evidence(action.payload.evidence, turn, state);
      const before = state.ai.profile;
      state.ai.profile = { ...before, revision: before.revision + 1, verified_labels: [...before.verified_labels.filter((row) => row.id !== action.payload.id), action.payload] };
      record('profile', 'profile', before, state.ai.profile); break;
    }
  }
  return changes;
}
function undo(receipt: ActionReceipt, state: JournalState, now: string) {
  for (const change of [...receipt.changes].reverse()) {
    if (change.entity === 'consumption' || change.entity === 'weight' || change.entity === 'symptom') {
      const list = change.entity === 'consumption' ? state.entries : change.entity === 'weight' ? state.weights : state.symptoms;
      const index = list.findIndex((row) => row.id === change.id); const current = list[index];
      if (!current || !same(current, change.after)) throw new Error('Unos je naknadno promenjen. Undo ga neće prepisati.');
      const restored = change.before ? { ...change.before as typeof current, local_revision: current.local_revision + 1, updated_at: now, dirty: 1 } : { ...current, deleted_at: now, updated_at: now, local_revision: current.local_revision + 1, dirty: 1 };
      Object.assign(list[index] = { ...current }, restored);
    } else if (change.entity === 'goals') {
      if (!same(state.goals, change.after)) throw new Error('Ciljevi su naknadno promenjeni.');
      state.goals = change.before as typeof state.goals;
    } else if (change.entity === 'profile') {
      if (!same(state.ai.profile, change.after)) throw new Error('AI kontekst je naknadno promenjen.');
      state.ai.profile = { ...change.before as typeof state.ai.profile, revision: state.ai.profile.revision + 1 };
    } else state.ai.memories = state.ai.memories.filter((row) => row.id !== change.id);
  }
  receipt.status = 'undone';
}
export function runAICommand(current: JournalState, command: AICommand): JournalState {
  const state: JournalState = JSON.parse(JSON.stringify(current));
  if (state.mode !== 'personal' && (command.type === 'receive' || command.type === 'resolve')) throw new Error('Otvori svoj dnevnik pre primene AI akcije.');
  if (command.type === 'bind_owner') {
    if (state.ai.ownerId && state.ai.ownerId !== command.id) throw new Error('Ovaj lokalni dnevnik pripada drugom nalogu.');
    state.ai.ownerId = command.id;
  } else if (command.type === 'measurement') {
    const {id,date,kg,period,now}=command;
    if (state.mode!=='personal'||!validDay(date,new Date(now))||!z.string().uuid().safeParse(id).success||
        !Number.isFinite(kg)||kg<=0||kg>=500||!['morning','night'].includes(period)) throw new Error('Proveri datum, težinu i doba dana.');
    if(state.weights.some(w=>w.id===id))return current;
    state.weights.push({id,weight_kg:kg,period,local_date:date,measured_at:date===localDate(new Date(now))?now:date+'T12:00:00.000Z',original_text:'Ručno merenje',updated_at:now,created_at:now,local_revision:1,server_revision:null,dirty:1,deleted_at:null});
  } else if (command.type === 'profile') {
    profileSchema.parse(command.profile);
    if (command.profile.revision !== state.ai.profile.revision) throw new Error('Kontekst je promenjen. Ponovo otvori podešavanja.');
    state.ai.profile = { ...command.profile, revision: command.profile.revision + 1 };
  } else if (command.type === 'insight') {
    const insight = state.ai.insights.find((row) => row.id === command.id);
    if (insight) { if (command.status) insight.status = command.status; if (command.bubbleShown !== undefined) insight.bubbleShown = command.bubbleShown; }
  } else if (command.type === 'start_turn') {
    if (state.mode !== 'personal') throw new Error('Otvori svoj dnevnik pre razgovora sa AI.');
    if (!command.text.trim() || command.text.length > 2000) throw new Error('Poruka treba da ima od 1 do 2000 znakova.');
    const old = state.ai.turns.find((row) => row.id === command.id);
    if (old) { if (old.status === 'complete') return current; old.status = 'sending'; old.error = null; }
    else state.ai.turns.push({ id: command.id, userText: command.text, createdAt: command.now, status: 'sending', error: null, response: null, receipts: [] });
  } else if (command.type === 'fail_turn') {
    const turn = state.ai.turns.find((row) => row.id === command.id);
    if (turn && turn.status !== 'complete') { turn.status = 'failed'; turn.error = command.error; }
  } else if (command.type === 'receive') {
    const turn = state.ai.turns.find((row) => row.id === command.id);
    if (!turn || turn.status === 'complete') return current;
    const response = responseSchema.parse(command.response);
    if (response.requestId !== turn.id || command.ids.length !== response.reply.actions.length || new Set(command.ids).size !== command.ids.length) throw new Error('AI odgovor ne odgovara ovom zahtevu.');
    const existingIds = new Set([...state.entries, ...state.weights, ...state.symptoms, ...state.ai.turns.flatMap((row) => row.receipts)].map((row) => row.id));
    if (command.ids.some((id) => !z.string().uuid().safeParse(id).success || existingIds.has(id))) throw new Error('ID akcije nije jedinstven.');
    if (response.reply.clarification && response.reply.actions.length) throw new Error('AI ne može upisati unos dok čeka pojašnjenje.');
    turn.response = response; turn.status = 'complete'; turn.error = null;
    turn.receipts = response.reply.actions.map((action, i) => {
      const id = command.ids[i];
      const required = requiresConfirmation(action, response.reply.actions.length);
      // Validate proposals as well, but discard their dry-run changes until explicit confirmation.
      const trial: JournalState = JSON.parse(JSON.stringify(state));
      const previewChanges = applyAction(action, id, turn, trial, command.now);
      return { id, action, timestamp: command.now, requiresConfirmation: required, status: required ? 'pending' : 'applied', previewChanges, changes: required ? [] : applyAction(action, id, turn, state, command.now) };
    });
    const insight = response.reply.proactiveInsight;
    const knownIds = new Set([...state.entries, ...state.weights, ...state.symptoms].filter((row) => !row.deleted_at).map((row) => row.id));
    if (insight && insight.evidence_ids.every((id) => knownIds.has(id)) && !state.ai.insights.some((row) => row.text.trim().toLowerCase() === insight.text.trim().toLowerCase())) state.ai.insights.push({ id: turn.id, text: insight.text, priority: insight.priority, createdAt: command.now, status: 'unread', bubbleShown: false });
  } else {
    const turn = state.ai.turns.find((row) => row.id === command.turnId);
    const receipt = turn?.receipts.find((row) => row.id === command.actionId);
    if (!turn || !receipt) throw new Error('Akcija nije pronađena.');
    if (command.decision === 'undo' && receipt.status === 'applied') undo(receipt, state, command.now);
    else if (command.decision === 'reject' && receipt.status === 'pending') receipt.status = 'rejected';
    else if (command.decision === 'confirm' && receipt.status === 'pending') { receipt.changes = applyAction(receipt.action, receipt.id, turn, state, command.now); receipt.status = 'applied'; }
    else return current;
  }
  state.ai.revision += 1;
  return state;
}
