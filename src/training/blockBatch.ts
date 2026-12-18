import { fold } from '../catalog/foods';
import { blockMoves, blockOrder, duplicate, hasVisibleRows, setCount } from './blocks';
import { importPlan } from './importPlan';
import type { Block, Training } from './model';
import { download, resolveLink } from './source';
import { ImportError } from './workbook';

export const batchLimit = 25;
export type SheetInput = { link: string; name: string };
export type CheckedSheet = SheetInput &
  ({ status: 'ready'; block: Block } | { status: 'existing' | 'repeated' | 'issue'; reason: string });

export function sheetLines(text: string): SheetInput[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s, i) => {
      const at = s.search(/https?:\/\//i);
      const label =
        at > 0
          ? s
              .slice(0, at)
              .replace(/[\s:–—.-]+$/, '')
              .trim()
          : '';
      const link = at > 0 ? s.slice(at) : s;
      return { link, name: !label ? 'Blok ' + (i + 1) : /^\d+$/.test(label) ? 'Blok ' + label : label };
    });
}

export function blockCount(n: number) {
  const last = n % 10;
  return (
    n +
    (last === 1 && n % 100 !== 11
      ? ' blok'
      : last >= 2 && last <= 4 && (n % 100 < 12 || n % 100 > 14)
        ? ' bloka'
        : ' blokova')
  );
}
export function blockSummary(b: Block) {
  const weeks = b.weeks.filter(hasVisibleRows);
  const moves = blockMoves(b);
  return {
    weeks: weeks.length,
    days: weeks.reduce((sum, w) => sum + Object.keys(w.days).length, 0),
    planned: moves.reduce((sum, m) => sum + setCount(m), 0),
    results: moves.reduce((sum, m) => sum + m.results.length, 0),
  };
}

const sameName = (a: string, b: string) => fold(a.trim()) === fold(b.trim());

export async function checkSheets(
  inputs: SheetInput[],
  blocks: Block[],
  signal: AbortSignal,
  makeId: () => string,
  progress: (rows: CheckedSheet[]) => void,
  read = download,
  reviewed: CheckedSheet[] = [],
) {
  if (!inputs.length || inputs.length > batchLimit) throw new Error('batch size');
  const rows: CheckedSheet[] = [];
  const seen = new Map<string, string>();
  async function check(input: SheetInput): Promise<CheckedSheet> {
    const { link, name } = input;
    const issue = (reason: string): CheckedSheet => ({ ...input, status: 'issue', reason });
    const source = resolveLink(link);
    if (/\s/.test(link) || source?.provider !== 'Google Sheets')
      return issue('Unesi ceo Google Sheets link u zasebnom redu.');
    const repeated = seen.get(source.key);
    if (repeated)
      return {
        ...input,
        status: 'repeated',
        reason: 'Isti link kao za „' + repeated + '“. Dodaje se samo jednom.',
      };
    const existing = duplicate(blocks, link);
    if (existing)
      return {
        ...input,
        status: 'existing',
        name: existing.source.name,
        reason: 'Sačuvana kopija ostaje nepromenjena.',
      };
    if (!name.trim() || name.length > 80) return issue('Naziv treba da ima od 1 do 80 znakova.');
    if (
      blocks.some((b) => sameName(b.source.name, name)) ||
      rows.some((r) => r.status === 'ready' && sameName(r.name, name))
    )
      return issue('Druga tabela ima taj naziv. Promeni naziv ili proveri link.');
    // Editing a single name or inaccessible link must not re-download every other workbook.
    const cached = reviewed.find((r) => r.status === 'ready' && r.link === link);
    if (cached?.status === 'ready') {
      seen.set(source.key, name);
      return {
        ...input,
        status: 'ready',
        block: { ...cached.block, source: { ...cached.block.source, name: name.trim() } },
      };
    }
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener('abort', cancel);
    const timeout = setTimeout(cancel, 35000);
    try {
      const bytes = await read(link, controller.signal);
      if (controller.signal.aborted) throw new Error('aborted');
      const weeks = importPlan(bytes);
      const id = makeId();
      const block: Block = {
        id,
        source: { blockId: id, provider: 'Google Sheets', name: name.trim(), link },
        weeks,
        readAt: Date.now(),
      };
      seen.set(source.key, name);
      return { ...input, status: 'ready', block };
    } catch (e) {
      return issue(
        controller.signal.aborted
          ? 'Tabela se predugo učitava. Pokušaj ponovo.'
          : e instanceof ImportError
            ? e.message
            : 'Proveri vezu i pristup tabeli pa pokušaj ponovo.',
      );
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
    }
  }
  // Keep at most one compressed workbook and its extracted XML in memory at a time.
  for (const input of inputs) {
    if (signal.aborted) break;
    const row = await check(input);
    if (signal.aborted) break;
    rows.push(row);
    progress([...rows]);
  }
  return rows;
}

export function readyBlocks(rows: CheckedSheet[]) {
  return rows.flatMap((row) => (row.status === 'ready' ? [row.block] : []));
}

// Commit one reviewed batch against the latest local library. Never replace an existing grant or switch an active plan.
export function addReady(
  current: Training,
  rows: CheckedSheet[],
  replaced: string[] = [],
): Partial<Training> | undefined {
  const added = readyBlocks(rows).sort(blockOrder);
  if (!added.length || added.length > batchLimit) return;
  const blocks = [...current.blocks];
  for (const b of added) {
    if (
      duplicate(blocks, b.source.link) ||
      blocks.some((other) => other.id === b.id || sameName(other.source.name, b.source.name))
    )
      return;
    blocks.push(b);
  }
  const waiting = new Map(
    (current.pendingSheets ?? [])
      .filter((p) => !replaced.includes(p.link))
      .map((entry) => [resolveLink(entry.link)?.key, entry]),
  );
  for (const entry of rows) {
    const source = resolveLink(entry.link);
    if (source?.provider !== 'Google Sheets' || /\s/.test(entry.link) || entry.name.length > 80) continue;
    if (entry.status === 'issue' && !duplicate(blocks, entry.link))
      waiting.set(source.key, { name: entry.name, link: entry.link });
  }
  const pendingSheets = [...waiting.values()].filter((entry) => !duplicate(blocks, entry.link));
  return {
    blocks,
    pendingSheets,
    ...(!current.blocks.length && !current.source ? { source: added[0].source } : {}),
  };
}
