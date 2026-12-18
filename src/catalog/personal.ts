import { z } from 'zod';
import { fold, foods, foodSearch, type Food } from './foods';
import { decimal } from '../domain/journal';

export const labelFields = {
  energy: 'Energija',
  protein: 'Proteini',
  carbs: 'Ugljeni hidrati',
  fat: 'Masti',
  sugar: 'Šećeri',
  salt: 'So',
};
export type LabelKey = keyof typeof labelFields;
export const keys = Object.keys(labelFields) as LabelKey[];
export type LabelText = Record<LabelKey, string>;
export const blank: LabelText = { energy: '', protein: '', carbs: '', fat: '', sugar: '', salt: '' };
export type Basis = '100g' | '100ml';
export const productKey = (name: string) =>
  fold(name)
    .replace(/\s+/g, ' ')
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/\s+%/g, '%');

// Only a check-digit-valid retail code can be associated with a product or sent for lookup.
// iOS can report a UPC-A as an EAN-13 with a leading zero.
export function retailCode(raw: string) {
  const code = raw.replace(/[\s-]/g, '');
  if (!/^(?:\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return '';
  const sum = [...code].reverse().reduce((s, n, i) => s + Number(n) * (i % 2 ? 3 : 1), 0);
  return sum % 10 ? '' : code.length === 12 ? '0' + code : code;
}

const mass = z.number().finite().min(0).max(100).nullable();
const productSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(120),
    basis: z.enum(['100g', '100ml']),
    created: z.number().finite(),
    energy: z.number().finite().min(0).max(1000).nullable(),
    protein: mass,
    carbs: mass,
    fat: mass,
    sugar: mass,
    salt: mass,
    publicCode: z
      .string()
      .refine((s) => !!retailCode(s))
      .optional(),
  })
  .refine(
    (p) => p.sugar === null || p.carbs === null || p.sugar <= p.carbs,
    'Količina šećera ne može da bude veća od ukupnih ugljenih hidrata.',
  );
export type Product = z.infer<typeof productSchema>;
export const savedCatalog = z.object({
  products: z.array(productSchema),
  links: z.record(
    z.string().refine((s) => !!retailCode(s)),
    z.string().min(1).max(120),
  ),
});
export type SavedCatalog = z.infer<typeof savedCatalog>;
export const emptyCatalog: SavedCatalog = { products: [], links: {} };

export function productFromLabel(
  id: string,
  name: string,
  basis: Basis,
  fields: LabelText,
  publicCode?: string,
): Product {
  const title = name.trim().replace(/\s+/g, ' ');
  if (!title || title.length > 120) throw Error('Upiši naziv proizvoda do 120 znakova.');
  const values = Object.fromEntries(
    keys.map((k) => {
      const v = decimal(fields[k], labelFields[k]);
      if (v != null && v > (k === 'energy' ? 1000 : 100))
        throw Error('Proveri vrednost za polje „' + labelFields[k] + '”.');
      return [k, v];
    }),
  );
  if (keys.every((k) => values[k] == null)) throw Error('Unesi bar jednu vrednost sa pakovanja.');
  const parsed = productSchema.safeParse({
    id,
    name: title,
    basis,
    created: Date.now(),
    ...values,
    publicCode,
  });
  if (!parsed.success) throw Error(parsed.error.issues[0]?.message || 'Proveri podatke sa pakovanja.');
  return parsed.data;
}

function asFood(p: Product): Food {
  return [
    p.name,
    p.basis,
    p.protein,
    p.carbs,
    p.fat,
    p.energy,
    {
      source: 'label',
      note: p.publicCode
        ? 'Potvrđeno sa pakovanja uz podatke iz Open Food Facts (ODbL).'
        : 'Tvoja deklaracija sa pakovanja.',
      links: p.publicCode ? ['https://world.openfoodfacts.org/product/' + p.publicCode] : undefined,
    },
  ];
}

export function buildCatalog(data: SavedCatalog) {
  const personal = data.products.map(asFood);
  const all = [...foods, ...personal];
  const ids = all.map((_, i) => (i < foods.length ? String(i) : data.products[i - foods.length].id));
  const byName = new Map(all.map((f, i) => [productKey(f[0]), i]));
  const indexOf = (name: string) => byName.get(productKey(name)) ?? -1;
  return {
    foods: all,
    findFoods: foodSearch(personal),
    ids,
    indexOf,
    resolve: (id?: string) => (id ? (all[ids.indexOf(id)] as Food | undefined) : undefined),
    forCode: (code: string) => indexOf(data.links[retailCode(code)] ?? ''),
  };
}

// Links and products are stored in a single write. Never replace an existing mapping.
export function register(data: SavedCatalog, code: string, title: string, fresh?: Product) {
  const catalog = buildCatalog(data);
  const known = catalog.indexOf(title);
  if (fresh && (known >= 0 || fresh.name !== title || catalog.ids.includes(fresh.id)))
    throw Error('Taj proizvod već postoji. Izaberi ga u pretrazi.');
  if (!fresh && known < 0) throw Error('Ponovo izaberi proizvod iz kataloga.');
  const name = fresh?.name ?? catalog.foods[known][0];
  const barcode = retailCode(code);
  if (code && !barcode) throw Error('Proveri cifre barkoda.');
  if (barcode && data.links[barcode] && data.links[barcode] !== name)
    throw Error('Ovaj barkod je već povezan sa drugim proizvodom.');
  const next = {
    products: fresh ? [...data.products, fresh] : data.products,
    links: barcode ? { ...data.links, [barcode]: name } : data.links,
  };
  return { next, id: fresh?.id ?? catalog.ids[known] };
}

const fieldNames: Record<LabelKey, RegExp> = {
  energy: /^(?:energi(?:ja|jska vrednost|ja kcal)|energy|kalorije|kcal)$/,
  protein: /^(?:proteini?|belancevine|proteins?)$/,
  carbs: /^(?:uglj(?:eni|\.)?\s*hidrati|uh|carbohydrates?|carbs)$/,
  fat: /^(?:masti?|fat|fats)$/,
  sugar: /^(?:(?:od toga|od kojih|od cega|of which)\s+)?(?:seceri?|sugars?)$/,
  salt: /^(?:so|sol|salt)$/,
};
// Reject unclear columns, missing units, "<" values and repeats instead of guessing.
export function pastedLabel(raw: string) {
  const lines = fold(raw)
    .split(/[\r\n;]+/)
    .map((s) => s.trim());
  const bases = new Set(
    lines.flatMap((s) => {
      const match = s.match(
        /^(?:(?:nutritivne vrednosti|nutritivne vrijednosti|vrednosti|nutrition facts)\s*)?(?:(?:na|za|per|u)\s*)?100\s*(ml|g)\s*:?$/,
      );
      return match ? [match[1]] : [];
    }),
  );
  if (bases.size !== 1) throw Error('Navedi jednu osnovu za celu deklaraciju, 100 g ili 100 ml.');
  const result = { ...blank };
  const seen = new Set<LabelKey>();
  for (const line of lines) {
    const match = line
      .replace(/^[-•–]\s*/, '')
      .match(/^([a-z .]+?)\s*:?\s*(?:\d+(?:[.,]\d+)?\s*kj\s*\/?\s*)?(\d+(?:[.,]\d+)?)\s*(g|kcal)$/);
    if (!match) continue;
    const k = keys.find((key) => fieldNames[key].test(match[1].trim()));
    if (!k || (k === 'energy' ? 'kcal' : 'g') !== match[3]) continue;
    result[k] = seen.has(k) ? '' : match[2].replace(',', '.');
    seen.add(k);
  }
  if (!keys.some((k) => result[k])) throw Error('Proveri nazive i jedinice. Unesi jednu vrednost po redu.');
  return { basis: (bases.has('ml') ? '100ml' : '100g') as Basis, fields: result };
}
