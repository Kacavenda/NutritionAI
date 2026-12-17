import { fold, foods, byPiece, isDrink } from '../catalog/foods';
import { referenceFoods } from '../catalog/usdaMatches';
import { drinkLabels } from '../catalog/drinkNutrients';
import references from '../catalog/sr28.json';
import type { JournalEntry } from './journal';
import { definitions, nutrientList, type NutrientName } from './nutrientNames';

export type Intake = Pick<JournalEntry, 'title' | 'item_kind' | 'unit' | 'quantity' | 'ai_metadata'>;
type Fact = { amount: number; source: string; url?: string; estimated: boolean };
type Facts = Partial<Record<NutrientName, Fact>>;
type Reference = { description: string; values: Record<string, number | undefined> };
const usda: Record<string, Reference> = references;
const usdaUrl = 'https://fdc.nal.usda.gov/download-datasets/';
const cupMl = 236.588;
// USDA SR28 WEIGHT.txt: grams per US cup or eight times the listed fl oz.
const cupGrams: Record<string, number> = {
  '01151': 245,
  '01174': 246,
  '01175': 244,
  '01211': 244,
  '01116': 245,
  '01120': 245,
  '14003': 29.7 * 8,
  '16120': 243,
};
const servingGrams: Record<string, number> = { '01123': 44, '01129': 44 };
const normalize = (name: string) => fold(name).replace(/\s+/g, ' ');
const catalog = new Map(foods.map((f) => [normalize(f[0]), f]));
// Exact aliases only. A sandwich containing chicken must not inherit the raw meat profile.
const aliases = new Map(
  Object.entries({
    'belo meso': 'Pileće belo meso bez kože',
    'bijelo meso': 'Pileće belo meso bez kože',
    'pilece belo meso': 'Pileće belo meso bez kože',
    'pileca prsa': 'Pileće belo meso bez kože',
    'pileci file': 'Pileće belo meso bez kože',
    'peceno belo meso': 'Pileće belo meso (pečeno)',
    'grilovano belo meso': 'Pileće belo meso (grilovano)',
    'kuvani pirinac': 'Beli pirinač (kuvan)',
    'kuvani beli pirinac': 'Beli pirinač (kuvan)',
    'sirovi pirinac': 'Beli pirinač (pre kuvanja)',
    'cijelo jaje': 'Celo jaje (M)',
    'celo jaje': 'Celo jaje (M)',
    jaje: 'Celo jaje (M)',
    jaja: 'Celo jaje (M)',
    'kuvano jaje': 'Celo jaje (kuvano)',
    'kuvana jaja': 'Celo jaje (kuvano)',
    mleko: 'Mleko (2,8% masti)',
    mlijeko: 'Mleko (2,8% masti)',
    jogurt: 'Običan jogurt',
    'mleko 2,8%': 'Mleko (2,8% masti)',
    'mleko 2.8%': 'Mleko (2,8% masti)',
    'aqua viva': 'Aqua Viva negazirana voda',
    rosa: 'Rosa negazirana voda',
    vodavoda: 'VodaVoda negazirana voda',
    'mg mivela': 'Mg Mivela gazirana voda',
    'knjaz milos': 'Knjaz Miloš gazirana voda',
    'cola zero': 'Coca-Cola Zero Sugar',
    'coca cola zero': 'Coca-Cola Zero Sugar',
    'monster ultra white': 'Monster Energy Ultra White (Zero Sugar)',
  }),
);
const cooked: Record<string, string> = {
  '05062': '05064',
  '05011': '05013',
  '20444': '20445',
  '01123': '01129',
  '20420': '20421',
  '11352': '11367',
};
// NIH ODS reference servings converted using USDA portion weights. Keep the
// serving basis explicit, since these amounts do not come from the SR28 table.
const additional: Record<string, [NutrientName, number, number, string][]> = {
  '09040': [
    ['Molibden', 15, 118, 'Molybdenum'],
    ['Hrom', 1, 118, 'Chromium'],
    ['Vitamin B7', 0.2, 75, 'Biotin'],
  ],
  '09003': [['Hrom', 1.4, 182, 'Chromium']],
  '11529': [['Hrom', 0.9, 123, 'Chromium']],
  '11935': [['Hrom', 1, 17, 'Chromium']],
  '11090': [['Vitamin B7', 0.4, 44, 'Biotin']],
  '16098': [['Hrom', 0.6, 16, 'Chromium']],
  '16090': [['Molibden', 11, 28.35, 'Molybdenum']],
  '18075': [
    ['Molibden', 12, 32, 'Molybdenum'],
    ['Hrom', 1, 32, 'Chromium'],
  ],
  '20445': [
    ['Molibden', 13, 79, 'Molybdenum'],
    ['Hrom', 0.6, 79, 'Chromium'],
  ],
  '15121': [
    ['Jod', 7, 85.05, 'Iodine'],
    ['Vitamin B7', 0.6, 85.05, 'Biotin'],
  ],
  '01129': [
    ['Jod', 31, 50, 'Iodine'],
    ['Vitamin B7', 10, 50, 'Biotin'],
  ],
  '01116': [['Vitamin B7', 0.2, 245, 'Biotin']],
  '01174': [
    ['Vitamin B7', 0.3, 246, 'Biotin'],
    ['Molibden', 22, 246, 'Molybdenum'],
  ],
  '01151': [['Jod', 84, 245, 'Iodine']],
};

function estimate(row: Intake, title: string, facts: Facts) {
  let id = referenceFoods[title];
  if (!id) return;
  const prep = row.ai_metadata?.preparation;
  if (prep === 'cooked') {
    if (cooked[id]) id = cooked[id];
    else if (usda[id].description.toLowerCase().includes('raw')) return;
  }
  const ref = usda[id];
  if (prep === 'raw' && /cooked|boiled|roasted/i.test(ref.description)) return;
  const grams =
    row.unit === 'g'
      ? row.quantity
      : row.unit === 'ml'
        ? (row.quantity * cupGrams[id]) / cupMl
        : row.quantity * servingGrams[id];
  if (!Number.isFinite(grams)) return;
  const basis = row.unit === 'portion' ? ' · ' + servingGrams[id] + ' g po komadu' : '';
  const source = 'USDA SR28 · ' + id + basis;
  for (const name of nutrientList) {
    const code = definitions[name][0];
    if (code === null) continue;
    const per100 = ref.values[code];
    if (per100 == null) continue;
    // SR28 reports fluoride in µg. The application displays it in mg.
    facts[name] = {
      amount: (per100 * grams) / 100 / (code === 313 ? 1000 : 1),
      source,
      url: usdaUrl,
      estimated: true,
    };
  }
  for (const [name, amount, weight, sheet] of additional[id] ?? []) {
    facts[name] = {
      amount: (amount * grams) / weight,
      source: 'NIH ODS · ' + sheet,
      url: 'https://ods.od.nih.gov/factsheets/' + sheet + '-HealthProfessional/',
      estimated: true,
    };
  }
}

// The journal already stores exact names, units and quantities through sync.
// Derive a single result per intake, including older entries, without changing the journal.
export function intakeFacts(row: Intake): Facts {
  const facts: Facts = {};
  if (row.item_kind === 'supplement' || !(row.quantity > 0) || !Number.isFinite(row.quantity)) return facts;
  const key = normalize(row.title);
  const item = catalog.get(key);
  const rice = key === 'beli pirinac' || key === 'pirinac' || key === 'riza';
  const riceState = rice && ['cooked', 'raw'].includes(row.ai_metadata?.preparation ?? '');
  const title = item?.[0] ?? aliases.get(key) ?? (riceState ? 'Beli pirinač (pre kuvanja)' : undefined);
  const drink = row.item_kind === 'beverage';
  if (title && drink === (row.unit === 'ml') && (!item || isDrink(item) === drink)) {
    const label = drink && drinkLabels[title];
    if (label) {
      const scale = row.quantity / label.ml;
      for (const name of nutrientList) {
        const amount = label.values[name];
        if (amount != null)
          facts[name] = {
            amount: amount * scale,
            source: 'Deklaracija',
            url: name === 'Vitamin B12' && label.extraUrl ? label.extraUrl : label.url,
            estimated: false,
          };
      }
      // EU 1169/2011, Annex I: salt (g) = sodium (g) × 2.5.
      if (label.salt != null && !facts.Natrijum)
        facts.Natrijum = {
          amount: ((label.salt * 1000) / 2.5) * scale,
          source: 'Preračunato iz soli',
          url: label.url,
          estimated: true,
        };
    } else if (!item || row.unit !== 'portion' || byPiece(item)) {
      estimate(row, title, facts);
    }
  }
  // Label values saved by the assistant are totals for this whole entry.
  const meta = row.ai_metadata;
  if (meta)
    for (const [name, value] of [
      ['Kalijum', meta.potassium_mg],
      ['Natrijum', meta.sodium_mg],
      ['Magnezijum', meta.magnesium_mg],
    ] as const) {
      if (value != null && Number.isFinite(value) && value >= 0)
        facts[name] = { amount: value, source: 'Sačuvana deklaracija', estimated: meta.is_estimated };
    }
  return facts;
}

export function microDiary(entries: JournalEntry[], from: string, to = from) {
  const days = new Map<string, { entry: JournalEntry; facts: Facts }[]>();
  for (const entry of new Map(entries.map((r) => [r.id, r])).values()) {
    if (
      entry.deleted_at ||
      entry.confirmed_intake !== 1 ||
      entry.local_date < from ||
      entry.local_date > to ||
      entry.item_kind === 'supplement'
    )
      continue;
    const day = days.get(entry.local_date) ?? [];
    day.push({ entry, facts: intakeFacts(entry) });
    days.set(entry.local_date, day);
  }
  return (name: NutrientName, day = to) => {
    const rows = days.get(day) ?? [];
    const items = rows.map(({ entry, facts }) => ({ entry, fact: facts[name] }));
    const available = items.filter((i) => i.fact).length;
    const amount = available ? items.reduce((n, i) => n + (i.fact?.amount ?? 0), 0) : null;
    return { items, available, amount, count: rows.length, estimated: items.some((i) => i.fact?.estimated) };
  };
}
