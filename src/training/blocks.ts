import type { Block, BlockWeek, Move, PlannedMove, Prescription, Training } from './model';
import { resolveLink } from './source';
import { fold } from '../catalog/foods';

export function selectedBlock(data: Training) {
  return data.blocks.find((block) => block.id === data.source?.blockId);
}
export function duplicate(blocks: Block[], link: string, except?: string) {
  const key = link && resolveLink(link)?.key;
  return key ? blocks.find((b) => b.id !== except && resolveLink(b.source.link)?.key === key) : undefined;
}
export function storeBlock(data: Training, block: Block, select: boolean): Partial<Training> {
  const blocks = [block, ...data.blocks.filter((b) => b.id !== block.id)];
  const activate = select || !data.blocks.length || selectedBlock(data)?.id === block.id;
  const pendingSheets = data.pendingSheets?.filter((entry) => !duplicate(blocks, entry.link));
  return {
    blocks,
    ...(pendingSheets ? { pendingSheets } : {}),
    ...(activate ? { source: block.source } : {}),
    draft: undefined,
  };
}
export function removeBlock(data: Training, id: string): Partial<Training> {
  const blocks = data.blocks.filter((b) => b.id !== id);
  const blockFolders = data.blockFolders?.map((folder) => ({
    ...folder,
    blockIds: folder.blockIds.filter((blockId) => blockId !== id),
  }));
  return {
    blocks,
    ...(blockFolders ? { blockFolders } : {}),
    ...(selectedBlock(data)?.id === id ? { source: blocks[0]?.source } : {}),
  };
}

export function blockOrder(a: Block, b: Block) {
  const number = (b: Block) => Number(b.source.name.match(/\d+/)?.[0] ?? 0);
  return number(b) - number(a) || b.readAt - a.readAt;
}
export const weekCount = (n: number) =>
  n + (n === 1 ? ' nedelja' : n >= 2 && n <= 4 ? ' nedelje' : ' nedelja');
export const dayLabel = (week: BlockWeek, index: number) =>
  week.numbered
    ? 'Dan ' + (index + 1)
    : ['Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota', 'Nedelja'][index];
export const setCount = (m: PlannedMove) => m.steps.reduce((n, step) => n + step.count, 0);
export function asMove(m: PlannedMove): Move {
  return {
    name: m.name,
    steps: m.steps,
    target: setCount(m),
    reps: m.steps[0]?.reps ?? '',
    rpe: null,
    note: '',
    sets: [],
  };
}
const normalize = (value?: string) =>
  (value ?? '')
    .trim()
    .replace(/[–—−]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/,/g, '.');

const interval = /^(\d+(?:\.\d+)?)\s*(?:kg)?-(\d+(?:\.\d+)?)\s*(?:kg)?$/i;
// The combined REP / LOAD RANGE column also holds rep counts, including intervals.
export function loadChoice(step?: Prescription) {
  if (!step) return;
  const range = normalize(step.range);
  if (range === '?') return '?';
  const match = range.match(interval);
  if (match && (step.rangeInKg || range !== normalize(step.reps)) && Number(match[1]) < Number(match[2]))
    return match[1] + '–' + match[2] + ' kg';
}
export function openingLoad(step?: Prescription) {
  return (
    !!step?.destination && !step.load && !!loadChoice(step) && step.row === step.destination?.exerciseRow
  );
}

function workload(step: Prescription) {
  const raw = normalize(step.load);
  const range = normalize(step.range);
  const fromLoad = raw.match(interval);
  const choice = loadChoice(step);
  const limits = choice && choice !== '?' ? choice : fromLoad && fromLoad[1] + '–' + fromLoad[2] + ' kg';
  const kg = raw.match(/^(\d+(?:\.\d+)?)\s*(?:kg)?$/i);
  const exact = kg ? kg[1] + ' kg' : fromLoad || !raw || /^[?-]$/.test(raw) ? '' : step.load;
  if (limits) return ['Raspon (' + limits + ')', exact];
  if (step.awaitingLoad) return ['Posle prve serije'];
  const note = range && range !== normalize(step.reps) && !/^[?-]$/.test(range) ? step.range : '';
  return [exact, note ? 'Raspon (' + note + ')' : exact && !choice ? '' : 'Raspon (?)'];
}

export function stepLabel(p: Prescription) {
  return [
    ...workload(p),
    p.count || p.reps ? (p.count || '–') + ' × ' + (p.reps || '–') : 'Bez zadate serije',
    p.effort && 'RPE ' + normalize(p.effort),
    p.tempo,
    p.video && 'Video ' + p.video,
    p.previous && 'Prošla nedelja ' + p.previous.replace(/(\d),(?=\d)/g, '$1.'),
    p.cellNote,
  ]
    .filter(Boolean)
    .join(' · ');
}
export function sourceLine(p: Prescription) {
  const c = p.client;
  const result =
    c && (c.load || c.reps || c.effort)
      ? [
          c.load && normalize(c.load).replace(/\s*kg$/i, '') + ' kg',
          c.count && c.count + ' ser.',
          c.reps && c.reps + ' pon.',
          c.effort && 'RPE ' + normalize(c.effort),
        ]
          .filter(Boolean)
          .join(' · ')
      : '';
  return [stepLabel(p), result && 'Klijent · ' + result, p.feedback && 'Komentar · ' + p.feedback]
    .filter(Boolean)
    .join('\n');
}
export function nextStep(move: Pick<Move, 'steps'>, index: number) {
  for (const step of move.steps ?? []) {
    if (index < step.count) return step;
    index -= step.count;
  }
}
export function stepFields(move: Move, index: number) {
  const step = nextStep(move, index);
  const numeric = (s?: string) => (s && /^\d+([.,]\d+)?$/.test(s) ? s.replace(',', '.') : '');
  return [
    step?.awaitingLoad ? '' : numeric(step?.load?.replace(/\s*kg$/i, '')),
    numeric(step?.reps),
    numeric(step?.effort),
  ];
}
// Older phone caches sometimes include the sheet name but lack row visibility information.
export function hasVisibleRows(week: BlockWeek | undefined) {
  return !!week?.sheet && week.visibleRowsOnly === true;
}
export function blockMoves(block: Block) {
  return block.weeks.flatMap((w) => (hasVisibleRows(w) ? Object.values(w.days).flat() : []));
}

// Only include entered client results, never a spreadsheet URL, notes or trainer targets.
export function comparisonDraft(blocks: Block[], exercise: string) {
  const clean = (s: string) =>
    s
      .replace(/https?:\S+|\S+@\S+/gi, '')
      .replace(/[\r\n]/g, ' ')
      .slice(0, 70);
  const rows: string[] = [];
  for (const block of [...blocks].sort(blockOrder)) {
    const sets = blockMoves(block)
      .filter((m) => fold(m.name) === fold(exercise))
      .flatMap((m) => m.results);
    if (!sets.length) continue;
    const best = sets.reduce((a, b) => (a.kg > b.kg || (a.kg === b.kg && a.reps >= b.reps) ? a : b));
    const volume = Math.round(sets.reduce((sum, s) => sum + s.kg * s.reps, 0));
    const n = block.source.name.match(/^(?:blok\s*)?(\d+)\b/i)?.[1];
    rows.push(
      (n ? 'Blok ' + n : clean(block.source.name)) +
        ' | ' +
        sets.length +
        ' | ' +
        best.kg +
        '×' +
        best.reps +
        ' | ' +
        volume,
    );
  }
  if (!rows.length) return '';
  let draft =
    'Uporedi rezultate za vežbu „' +
    clean(exercise) +
    '“ po blokovima. Koristi samo unete rezultate, uzmi u obzir različit broj ponavljanja i moguće nepotpune zapise. Bez izmena dnevnika.\nBlok | serije | najteže kg × pon. | obim kg\n';
  for (const row of rows) {
    if (draft.length + row.length >= 1950) return draft + 'Prikazan je deo blokova.';
    draft += row + '\n';
  }
  return draft.trim();
}
