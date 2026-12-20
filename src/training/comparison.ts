import { fold } from '../catalog/foods';
import { blockMoves, blockOrder } from './blocks';
import type { Block } from './model';

export const exerciseKey = (s: string) => fold(s.trim().replace(/\s+/g, ' '));
export const repOptions = ['1', '2', '3', '4', '5'];
export const repLabel = (n: number) => n + (n % 10 === 1 && n % 100 !== 11 ? ' ponavljanje' : ' ponavljanja');
export const shortBlock = (b: Block) => b.source.name.match(/^(?:blok\s*)?(\d+)$/i)?.[1] ?? b.source.name;

export function exercises(blocks: Block[], reps: number) {
  const names = new Map<string, string>();
  const recorded = new Set<string>();
  for (const block of blocks) {
    for (const m of blockMoves(block)) {
      const k = exerciseKey(m.name);
      if (!names.has(k)) names.set(k, m.name);
      if (m.results.some((s) => s.reps === reps)) recorded.add(k);
    }
  }
  return [...names.values()].sort(
    (a, b) =>
      Number(recorded.has(exerciseKey(b))) - Number(recorded.has(exerciseKey(a))) || a.localeCompare(b),
  );
}

export function compareBlocks(blocks: Block[], exercise: string, reps: number) {
  const chosen = exerciseKey(exercise);
  return [...blocks]
    .sort((a, b) => blockOrder(b, a))
    .map((block) => {
      const moves = blockMoves(block).filter((m) => exerciseKey(m.name) === chosen);
      const results = moves.flatMap((m) => m.results).filter((set) => set.reps === reps);
      const steps = moves.flatMap((m) => m.steps).filter((step) => Number(step.reps) === reps);
      const planned = steps.reduce((total, p) => total + p.count, 0);
      const efforts = results.flatMap((s) => (s.rpe === null ? [] : [s.rpe]));
      const kg = results.reduce<number | null>(
        (best, s) => (best === null || s.kg > best ? s.kg : best),
        null,
      );
      return {
        block,
        kg,
        done: results.length,
        planned,
        average: efforts.length ? efforts.reduce((sum, n) => sum + n, 0) / efforts.length : null,
      };
    });
}
export type ComparisonRow = ReturnType<typeof compareBlocks>[number];
export function weightChange(rows: ComparisonRow[]) {
  const first = rows[0]?.kg,
    last = rows[rows.length - 1]?.kg;
  return rows.length < 2 || first == null || last == null ? null : Math.round((last - first) * 1000) / 1000;
}
