import { addReady, batchLimit, type CheckedSheet } from './blockBatch';
import { duplicate, hasVisibleRows } from './blocks';
import type { Block, Training } from './model';
import { resolveLink } from './source';
import { fold } from '../catalog/foods';

// Only the desktop's locally sealed export is accepted. Pairing and write access never travel in it.
export function readBlockBatch(text: string): { id: string; blocks: Block[] } {
  const payload = JSON.parse(text);
  if (
    payload?.version !== 1 ||
    typeof payload.id !== 'string' ||
    !/^[a-f0-9-]{36}$/.test(payload.id) ||
    !Array.isArray(payload.blocks) ||
    !payload.blocks.length ||
    payload.blocks.length > batchLimit
  )
    throw Error('batch');
  const seen = new Set<string>();
  const blocks = payload.blocks.map((b: Block, i: number): Block => {
    const link = b.source.link;
    const ref = resolveLink(link);
    if (
      !ref ||
      ref.provider !== 'Google Sheets' ||
      seen.has(ref.key) ||
      !Array.isArray(b.weeks) ||
      !b.weeks.length ||
      b.source.name !== 'Blok ' + (i + 1) ||
      !Number.isFinite(b.readAt) ||
      !b.weeks.every(
        (w) =>
          hasVisibleRows(w) &&
          Object.values(w.days)
            .flat()
            .every((m) => Array.isArray(m.steps) && Array.isArray(m.results)),
      )
    )
      throw Error('block');
    seen.add(ref.key);
    return {
      id: b.id,
      readAt: b.readAt,
      source: { link, name: b.source.name, provider: 'Google Sheets', blockId: b.id },
      weeks: b.weeks,
    };
  });
  return { id: payload.id, blocks };
}

export function receiveBlocks(
  current: Training,
  batch: ReturnType<typeof readBlockBatch>,
  makeId: () => string,
) {
  const added: CheckedSheet[] = [];
  const library = [...current.blocks];
  for (const sourceBlock of batch.blocks) {
    const { link, name } = sourceBlock.source;
    if (duplicate(library, link)) continue;
    // A local or demo block can already own this name, without belonging to this sheet.
    let label = name;
    for (let suffix = 1; library.some((b) => fold(b.source.name.trim()) === fold(label)); suffix++)
      label = name + ' · Google Sheets' + (suffix === 1 ? '' : ' ' + suffix);
    const id = makeId();
    const block = { ...sourceBlock, id, source: { ...sourceBlock.source, blockId: id, name: label } };
    library.push(block);
    added.push({ status: 'ready', name: label, link, block });
  }
  const patch = added.length ? addReady(current, added) : {};
  if (!patch) throw Error('conflict');
  return { ...patch, receivedBlockBatch: batch.id };
}
