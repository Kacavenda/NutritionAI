import type { EntryDraft } from '../domain/journal';
import { foods, type Food } from './products';

export { foods, type Food };
export type Filter = 'all' | 'food' | 'beverage';

const transliteration: Record<string, string> = {
  а:'a', б:'b', в:'v', г:'g', д:'d', ђ:'đ', е:'e', ж:'ž', з:'z', и:'i', ј:'j', к:'k', л:'l',
  љ:'lj', м:'m', н:'n', њ:'nj', о:'o', п:'p', р:'r', с:'s', т:'t', ћ:'ć', у:'u', ф:'f',
  х:'h', ц:'c', ч:'č', џ:'dž', ш:'š',
};
export const fold = (s: string) =>
  s.toLowerCase()
    .replace(/[а-яђјљњћџ]/g, (c) => transliteration[c] ?? c)
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const normalize = (s: string) => fold(s)
  .replace(/(\d)[.,](?=\d)/g, '$1.')
  .replace(/(\d)\s*(ml|g)\b/g, '$1 $2')
  .replace(/[^a-z0-9.]+/g, ' ').trim();
const compact = (s: string) => s.replace(/ /g, '');
export const isDrink = (food: Food) => food[1] === '100ml';
export const byPiece = (food: Food) => !food[1].startsWith('100');
export const basisText = (food: Food) => food[1].replace('100', '100 ');
export const amountFor = (food: Food) => food[6]?.amount ?? (byPiece(food) ? 1 : 100);
export const isWholeItem = (title: string) => title === 'Cijelo jaje' || title === 'Celo jaje' ||
  foods.some((food) => byPiece(food) && title === food[0]);
export function sourceLabel(food: Food) {
  switch (food[6]?.source) {
    case 'water': return 'Obična voda';
    case 'label': return 'Deklaracija';
    case 'manual':
    case 'tablet': return 'Za dopunu';
    case 'table':
    case undefined: return 'Iz tabele';
    default: return 'Procena';
  }
}

function indexFood(food: Food, id: number) {
  const [name] = food;
  const aliases = [
    food[6]?.aliases,
    name.startsWith('Powerade') && 'poverejd pauer ejd paverade paverej pavere power ade izotonik sportski napitak',
    name.startsWith('Aqua Viva') && 'akva viva aquaviva',
    /^(Monster Energy|Guarana|Red Bull)/.test(name) && 'energetsko piće energetski napitak',
    /šejk|Milkshake/.test(name) && 'mlečni milkshake mleko shake šejk milk šejk napitak',
    name.includes('Protein') && 'proteinski',
    name.includes('bregov') && 'zbregov z bregov vindija',
    name.startsWith('Coca-Cola') && 'cocacola kokakola',
    isDrink(food) && food[6]?.amount && food[6].amount + ' ml',
  ].filter(Boolean).join(' ');
  const title = normalize(name);
  const text = normalize(name + ' ' + aliases);
  return { id, kind: isDrink(food) ? 'beverage' : 'food', title, text, joined: compact(text) };
}
const baseIndex = foods.map(indexFood);

export function foodSearch(extra: readonly Food[]) {
  const index = [...baseIndex, ...extra.map((f, i) => indexFood(f, baseIndex.length + i))];
  return (query: string, filter: Filter = 'all') => {
    const q = normalize(query).replace(/\b(?:koka kola|kola|kokakola)\b/g, 'coca cola');
    const words = q.split(' ');
    const hits = index.filter((row) => (filter === 'all' || filter === row.kind) &&
      words.every((word) => row.text.includes(word) || row.joined.includes(word)));
    if (q) {
      const score = (row: typeof index[number]) =>
        row.title === q ? 0 : row.title.startsWith(q) ? 1 : row.title.includes(q) ? 2 :
        words.every((word) => row.title.includes(word)) ? 3 : 4;
      hits.sort((a,b) => score(a) - score(b) || a.id - b.id);
    }
    return hits.map((row) => row.id);
  };
}
export const findFoods = foodSearch([]);
export function portionFor(food: Food, quantity: number) {
  const factor = byPiece(food) ? quantity : quantity / 100;
  const scale = (n: number | null) => n === null ? null : Math.round(n * factor * 1000) / 1000;
  return { protein: scale(food[2]), carbs: scale(food[3]), fat: scale(food[4]), energy: scale(food[5]) };
}

// Both entry forms supply one consumption row. Per-piece entries store totals for the whole portion.
export function catalogDraft(food: Food, draft: EntryDraft, quantity: string): EntryDraft {
  const piece = byPiece(food);
  const count = Number(quantity.replace(',', '.'));
  const values = portionFor(food, piece ? count : 100);
  const source = food[6]?.source;
  return {
    ...draft, title: food[0], kind: isDrink(food) ? 'beverage' : 'food', quantity,
    unit: isDrink(food) ? 'ml' : piece ? 'portion' : 'g',
    basis: piece ? 'portion' : '100',
    source: source === 'water' || source === 'label' ? source : 'estimate',
    energy: values.energy?.toString() ?? '', protein: values.protein?.toString() ?? '',
    carbs: values.carbs?.toString() ?? '', fat: values.fat?.toString() ?? '',
  };
}
