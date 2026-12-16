import type { SupabaseClient } from '@supabase/supabase-js';
import type { JournalRepository, JournalState } from '../domain/journal';
import { canonical, journalItems, keyOf, materialize, parseRow, type Checkpoint, type Item, type Row } from './records';

export type Change = Item & { base: number; operation_id: string };
export type Conflict = { device: Item; cloud: Row };
export type Decision = Conflict & { keep: 'device' | 'cloud' };
export type Transport = {
  pull: (cursor: number) => Promise<unknown>;
  push: (batch: Change[]) => Promise<unknown>;
};
export function transport(client: SupabaseClient, owner: string, signal: AbortSignal): Transport {
  async function call(name: string, args: Record<string,unknown>) {
    const { data, error } = await client.rpc(name, { p_owner: owner, ...args }).abortSignal(signal);
    if (error) throw new Error(error.code === '42501' ? 'unauthorized' : 'retry');
    return data;
  }
  return {
    pull: (cursor) => call('nutritionai_pull', { p_after: cursor }),
    push: (changes) => call('nutritionai_push', { p_changes: changes }),
  };
}

export function requireOwner(state: JournalState, owner: string) {
  if (!owner || state.mode !== 'personal' || state.ai.ownerId !== owner) throw new Error('unauthorized');
}
export function unchanged(before: JournalState, after: JournalState) {
  if (canonical(before) !== canonical(after)) throw new Error('retry');
}

export async function synchronize(
  repo: JournalRepository, owner: string, api: Transport, id: (content: string) => Promise<string>,
  signal: AbortSignal, decision?: Decision,
): Promise<{ conflict?: Conflict; updated?: JournalState }> {
  const ensureActive = () => { if (signal.aborted) throw new Error('cancelled'); };
  const { state, checkpoint } = await repo.syncSnapshot();
  requireOwner(state, owner);
  const base = checkpoint ?? { owner, rows: {}, cursor: 0 };
  if (base.owner !== owner) throw new Error('unauthorized');
  const next: Checkpoint = { ...base, rows: { ...base.rows } };
  const device = journalItems(state, base);
  // Read in server order. The cursor advances only in the same local transaction as all merged records.
  for (;;) {
    ensureActive();
    const page = await api.pull(next.cursor);
    if (!Array.isArray(page) || page.length > 50) throw new Error('invalid');
    for (const value of page) {
      const row = parseRow(value);
      if (row.rev <= next.cursor) throw new Error('invalid');
      const key = keyOf(row);
      // A page can overlap an acknowledged write when the pull cursor trails a push.
      if (!next.rows[key] || next.rows[key].rev <= row.rev) next.rows[key] = row;
      next.cursor = row.rev;
    }
    if (page.length < 50) break;
  }

  const changes: Change[] = [];
  const pending: Conflict[] = [];
  for (const [key, local] of device) {
    const server = next.rows[key];
    const last = base.rows[key];
    const content = canonical(local.body);
    if (server && content === canonical(server.body)) continue;
    if (last && content === canonical(last.body)) continue;
    if (server && server.rev !== last?.rev) {
      const match = decision && keyOf(decision.cloud) === key && decision.cloud.rev === server.rev &&
        canonical(decision.device.body) === content;
      if (!match) {
        pending.push({ device: local, cloud: server });
        continue;
      }
      if (decision.keep === 'cloud') continue;
    }
    parseRow({ ...local, rev: 1 });
    const baseRev = server?.rev ?? 0;
    const operation_id = await id(canonical([owner,key,baseRev,local.body]));
    changes.push({ ...local, base: baseRev, operation_id });
  }
  // Keep the baseline for unresolved items. A further pull after a choice checks both versions again.
  // Only resolve the explicitly reviewed item when multiple conflicts exist.
  if (pending.length) {
    if (!decision || pending.some(c => keyOf(c.cloud) === keyOf(decision.cloud))) return { conflict: pending[0] };
    const reviewedKey = keyOf(decision.cloud);
    if (next.rows[reviewedKey]?.rev !== decision.cloud.rev ||
        canonical(device.get(reviewedKey)) !== canonical(decision.device)) return { conflict: pending[0] };
    for (const c of pending) {
      const key = keyOf(c.cloud);
      if (base.rows[key]) next.rows[key] = base.rows[key];
      else delete next.rows[key];
    }
    next.cursor = base.cursor;
  }
  for (let start=0; start<changes.length; start+=25) {
    ensureActive();
    const batch = changes.slice(start,start+25);
    const ack = await api.push(batch);
    if (!Array.isArray(ack) || ack.length !== batch.length) throw new Error('retry');
    for (const [index, { kind, item_id, body, operation_id, base: rev }] of batch.entries()) {
      const receipt = ack[index];
      if (!receipt || receipt.operation_id !== operation_id || !Number.isSafeInteger(receipt.rev) || receipt.rev <= rev) throw new Error('retry');
      next.rows[keyOf({ kind, item_id })] = { kind,item_id,body,rev:receipt.rev };
    }
  }
  ensureActive();
  if (!pending.length && !changes.length && next.cursor === base.cursor && checkpoint) return {};
  const merged = { ...next.rows };
  for (const c of pending) merged[keyOf(c.device)] = { ...c.device, rev: c.cloud.rev };
  const updated = materialize(state,merged);
  await repo.commitSync(state, checkpoint, updated, next, signal, !!pending.length);
  return { updated, conflict: pending[0] };
}
