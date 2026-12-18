import type { Product } from '../catalog/personal';
import { doseValues, type Dose } from './supplements';
import { fold, foods, byPiece, isDrink } from '../catalog/foods';
import { labelFacts } from '../catalog/labelFacts';
import { matchProduct, productById } from '../catalog/supplementProducts';
import { partialProfiles, referenceMixes, referenceFoods } from '../catalog/usdaMatches';
import { drinkLabels } from '../catalog/drinkNutrients';
import uk from '../catalog/cofid.json';
import references from '../catalog/sr28.json';
import type { JournalEntry } from './journal';
import { definitions, nutritionList, trackedList, type NutrientName } from './nutrientNames';

export type Intake = Pick<JournalEntry, 'title' | 'item_kind' | 'unit' | 'quantity' | 'ai_metadata'>;
type Fact = { amount: number; source: string; url?: string; estimated: boolean };
type Facts = Partial<Record<NutrientName, Fact>>;
type Reference = { description: string; values: Record<string, number | undefined> };
const usda: Record<string, Reference> = references;
const cofid: Record<
  string,
  { code: string; description: string; values: Partial<Record<NutrientName, number>> }
> = uk;
const ukUrl = 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid';
const usdaUrl = 'https://fdc.nal.usda.gov/download-datasets/';
const cupMl = 236.588;
// USDA SR28 WEIGHT.txt: grams per US cup or eight times the listed fl oz.
const cupGrams: Record<string, number> = {
  '09016': 248,
  '09128': 247,
  '09135': 253,
  '09152': 244,
  '09206': 248,
  '09273': 250,
  '09404': 247,
  '11655': 236,
  '11886': 243,
  '14201': 236.8,
  '14202': 236.8,
  '14209': 236.8,
  '14210': 236.8,
  '14278': 245,
  '14355': 236.8,
  '14545': 236.8,
  '01151': 245,
  '01174': 246,
  '01175': 244,
  '01211': 244,
  '01116': 245,
  '01120': 245,
  '14003': 29.7 * 8,
  '16120': 243,
  '14411': 237,
  '14305': 237,
  '01103': 250,
  '01111': 28.4 * 8,
  '14091': 262,
  '14639': 240,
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
    espreso: 'Espreso bez šećera',
    espresso: 'Espreso bez šećera',
    'filter kafa': 'Filter kafa bez šećera',
    'zeleni caj': 'Zeleni čaj bez šećera',
    'crni caj': 'Crni čaj bez šećera',
    'cedjena pomorandza': 'Sok od pomorandže, sveže ceđen',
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
  '05064': [['Molibden', 9, 85.05, 'Molybdenum']],
  '07029': [['Hrom', 3.6, 85.05, 'Chromium']],
  '05219': [['Hrom', 1.7, 85.05, 'Chromium']],
  '11253': [['Hrom', 1.8, 141.75, 'Chromium']],
  '01009': [
    ['Jod', 14, 28.35, 'Iodine'],
    ['Vitamin B7', 0.4, 28.35, 'Biotin'],
  ],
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

const mineralOnly = new Set<NutrientName>([
  'Kalijum',
  'Magnezijum',
  'Fosfor',
  'Bakar',
  'Mangan',
  'Cink',
  'Selen',
]);
function usable(profile: string | undefined, name: NutrientName) {
  if (!profile) return true;
  switch (profile) {
    case 'plain':
      return [
        'Vlakna',
        'Šećeri',
        'Kofein',
        'Holesterol',
        'Zasićene masti',
        'Mononezasićene masti',
        'Polinezasićene masti',
        'Trans masti',
      ].includes(name);
    case 'milk':
      return mineralOnly.has(name) || ['Kalcijum', 'Vitamin B2', 'Vitamin B12'].includes(name);
    case 'plant':
      return ['Kalijum', 'Magnezijum', 'Fosfor', 'Mangan', 'Cink'].includes(name);
    case 'grain':
      return mineralOnly.has(name) || name === 'Vlakna';
    default:
      return (
        mineralOnly.has(name) || ['Gvožđe', 'Kalcijum', 'Vitamin B2', 'Vitamin B12', 'Holin'].includes(name)
      );
  }
}
function estimate(row: Intake, title: string, facts: Facts) {
  const mix = referenceMixes[title];
  const profile = partialProfiles[title];
  let id = mix?.[0] ?? referenceFoods[title];
  if (!id && !cofid[title]) return;
  const prep = row.ai_metadata?.preparation;
  if (prep === 'cooked') {
    if (cooked[id]) id = cooked[id];
    else if (usda[id]?.description.toLowerCase().includes('raw')) return;
  }
  const ref = usda[id];
  if (prep === 'raw' && /cooked|boiled|roasted/i.test(ref?.description ?? cofid[title]?.description)) return;
  const grams =
    row.unit === 'g'
      ? row.quantity
      : row.unit === 'ml'
        ? (row.quantity * cupGrams[id]) / cupMl
        : row.quantity * servingGrams[id];
  if (!Number.isFinite(grams)) return;
  const basis = row.unit === 'portion' ? ' · ' + servingGrams[id] + ' g po komadu' : '';
  // CoFID data is per 100 g. Do not carry a raw profile over to a cooked intake.
  const ukItem = !mix && id === referenceFoods[title] ? cofid[title] : undefined;
  if (ukItem && (!profile || profile === 'grain' || profile === 'mixed')) {
    for (const name of nutritionList) {
      if (profile === 'mixed' && !usable(profile, name)) continue;
      const amount = ukItem.values[name];
      if (amount != null)
        facts[name] = {
          amount: (amount * grams) / 100,
          estimated: true,
          url: ukUrl,
          source: 'CoFID 2021 · ' + ukItem.code + basis,
        };
    }
  }
  if (!ref) return;
  const ids = mix ?? [id];
  const source =
    (mix ? 'Jednaki delovi · ' : profile ? 'Sličan sastav · ' : '') + 'USDA SR28 · ' + ids.join('/') + basis;
  for (const name of nutritionList) {
    if (!usable(profile, name) || (profile === 'grain' && ukItem && facts[name])) continue;
    const code = definitions[name][0];
    if (code === null) continue;
    const samples = ids.map((key) => usda[key].values[code]);
    if (samples.some((value) => value == null)) continue;
    const per100 = samples.reduce<number>((sum, value) => sum + value!, 0) / samples.length;
    // SR28 reports fluoride in µg, EPA and DHA in g. Display all three in mg.
    const conversion = code === 313 ? 0.001 : code === 621 || code === 629 ? 1000 : 1;
    facts[name] = {
      amount: ((per100 * grams) / 100) * conversion,
      source,
      url: usdaUrl,
      estimated: true,
    };
  }
  if (profile || mix) return;
  for (const [name, amount, weight, sheet] of additional[id] ?? []) {
    facts[name] = {
      amount: (amount * grams) / weight,
      source: 'NIH ODS · ' + sheet,
      url: 'https://ods.od.nih.gov/factsheets/' + sheet + '-HealthProfessional/',
      estimated: true,
    };
  }
}

// EU 1169/2011 Annex I. Treat salt and sodium as equivalent views of one
// source, never sum the two. A direct measurement wins over a conversion.
function completeSalt(facts: Facts) {
  const { So: salt, Natrijum: sodium } = facts;
  if (salt && !sodium)
    facts.Natrijum = { ...salt, amount: salt.amount * 400, estimated: true, source: 'Preračunato iz soli' };
  if (sodium && !salt)
    facts.So = {
      ...sodium,
      amount: sodium.amount / 400,
      estimated: true,
      source: 'Preračunato iz natrijuma',
    };
  return facts;
}

// The journal already stores exact names, units and quantities through sync.
// Derive a single result per intake, including older entries, without changing the journal.
export function intakeFacts(row: Intake & Partial<Pick<JournalEntry,'created_at'|'source'|'input_values'|'basis'>>, products: readonly Product[] = []): Facts {
  const facts: Facts = {};
  if (row.item_kind === 'supplement' || !(row.quantity > 0) || !Number.isFinite(row.quantity)) return facts;
  const key = normalize(row.title);
  const own = products.find(p => p.name === row.title && p.basis === '100' + row.unit);
  if (own && row.unit === (row.item_kind === 'beverage' ? 'ml' : 'g') &&
      (!row.created_at || Date.parse(row.created_at) >= own.created) &&
      (!row.source || row.source === 'label') &&
      (!row.input_values || (row.basis === '100' && row.input_values.energy_kcal === own.energy &&
        row.input_values.protein_g === own.protein && row.input_values.carbs_g === own.carbs &&
        row.input_values.fat_g === own.fat))) {
    for (const [n, value] of [['So',own.salt],['Šećeri',own.sugar]] as const)
      if (value != null) facts[n] = {
        amount: value * row.quantity / 100, estimated:false, source:'Tvoja deklaracija',
        url: own.publicCode ? 'https://world.openfoodfacts.org/product/' + own.publicCode : undefined,
      };
    return completeSalt(facts);
  }
  const item = catalog.get(key);
  const rice = key === 'beli pirinac' || key === 'pirinac' || key === 'riza';
  const riceState = rice && ['cooked', 'raw'].includes(row.ai_metadata?.preparation ?? '');
  const title = item?.[0] ?? aliases.get(key) ?? (riceState ? 'Beli pirinač (pre kuvanja)' : undefined);
  const drink = row.item_kind === 'beverage';
  const match = title ? catalog.get(normalize(title)) : undefined;
  if (title && drink === (row.unit === 'ml') && (!match || isDrink(match) === drink)) {
    if (!match || row.unit !== 'portion' || byPiece(match)) estimate(row, title, facts);
    // The food catalog counts whole tablets. Reuse the exact versioned
    // supplement label, without treating a gram or a reminder as a tablet.
    if (title === 'OstroVit Electrolyte Tabs' && row.unit === 'portion' && row.item_kind === 'food') {
      const tabs = productById('ov-electro-v1');
      if (tabs?.unit === 'Tableta') {
        const values = doseValues(tabs, row.quantity);
        for (const n of nutritionList) {
          const amount = values[n];
          if (amount != null)
            facts[n] = { amount, source: 'OstroVit · 90 tableta', url: tabs.url, estimated: false };
        }
      }
    }
    const label = drink && drinkLabels[title];
    if (label) {
      const scale = row.quantity / label.ml;
      for (const name of nutritionList) {
        const amount = name === 'So' ? label.salt : label.values[name];
        if (amount != null)
          facts[name] = {
            amount: amount * scale,
            source: 'Deklaracija',
            url: name === 'Vitamin B12' && label.extraUrl ? label.extraUrl : label.url,
            estimated: false,
          };
      }
    }
    for (const data of labelFacts[title] ?? []) {
      if (row.unit !== data.unit) continue;
      for (const name of nutritionList) {
        const amount = data.values[name];
        if (amount == null || (data.estimated && facts[name]?.estimated === false)) continue;
        if (name === 'So' && facts.Natrijum?.estimated) delete facts.Natrijum;
        facts[name] = {
          amount: (amount * row.quantity) / data.basis,
          url: data.url,
          estimated: !!data.estimated,
          source: data.source ?? (data.estimated ? 'Uporedna deklaracija' : 'Deklaracija'),
        };
      }
    }
  }
  // Generic tables and product recipes may not share the same macros.
  // Drop contradictory subcomponents. Never clamp a measurement to the parent.
  if (match && row.ai_metadata?.preparation !== 'cooked') {
    const scale = byPiece(match) ? row.quantity : row.quantity / 100;
    const fat = match[4],
      carbs = match[3];
    if (carbs != null && (facts['Šećeri']?.amount ?? 0) > carbs * scale + 1e-8) delete facts['Šećeri'];
    if (fat != null)
      for (const n of [
        'Zasićene masti',
        'Mononezasićene masti',
        'Polinezasićene masti',
        'Trans masti',
      ] as const)
        if ((facts[n]?.amount ?? 0) > fat * scale + 1e-8) delete facts[n];
  }
  // Label values saved by the assistant are totals for this whole entry.
  const meta = row.ai_metadata;
  if (meta)
    for (const [name, value] of [
      ['Kalijum', meta.potassium_mg],
      ['Natrijum', meta.sodium_mg],
      ['Magnezijum', meta.magnesium_mg],
    ] as const) {
      if (value != null && Number.isFinite(value) && value >= 0) {
        if (
          meta.is_estimated &&
          (facts[name]?.estimated === false || (name === 'Natrijum' && facts.So?.estimated === false))
        )
          continue;
        if (name === 'Natrijum') delete facts.So;
        facts[name] = {
          amount: value,
          source: meta.is_estimated ? 'Dnevnik' : 'Sačuvana deklaracija',
          estimated: meta.is_estimated,
        };
      }
    }
  return completeSalt(facts);
}

export function microDiary(entries: JournalEntry[], from: string, to = from, doses: Dose[] = [], products: readonly Product[] = []) {
  const days = new Map<string, { entry: Intake & { id: string }; facts: Facts; dose?: Dose }[]>();
  for (const dose of new Map(doses.map((d) => [d.date + ':' + d.id, d])).values()) {
    if (dose.date < from || dose.date > to) continue;
    const day = days.get(dose.date) ?? [];
    const values = doseValues(dose);
    const facts: Facts = {};
    const product = matchProduct(dose.productId, dose);
    for (const name of trackedList) {
      const amount = values[name];
      if (amount != null)
        facts[name] = {
          amount,
          estimated: false,
          source: product ? 'Deklaracija' : 'Uneta deklaracija',
          url: product?.url,
        };
    }
    day.push({
      entry: {
        id: dose.id,
        title: dose.name,
        quantity: dose.quantity,
        unit: 'portion',
        item_kind: 'supplement',
      },
      facts: completeSalt(facts),
      dose,
    });
    days.set(dose.date, day);
  }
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
    const facts = intakeFacts(entry, products);
    for (const [name, value] of [
      ['Energija', entry.energy_kcal],
      ['Proteini', entry.protein_g],
      ['Ugljeni hidrati', entry.carbs_g],
      ['Masti', entry.fat_g],
    ] as const) {
      if (value != null)
        facts[name] = {
          amount: value,
          estimated: entry.source === 'estimate' || !!entry.ai_metadata?.is_estimated,
          source: 'Dnevnik',
        };
    }
    day.push({ entry, facts });
    days.set(entry.local_date, day);
  }
  return (name: NutrientName, day = to) => {
    const rows = days.get(day) ?? [];
    const items = rows.map(({ entry, facts, dose }) => ({ entry, fact: facts[name], dose }));
    const available = items.filter((i) => i.fact).length;
    const amount = available ? items.reduce((n, i) => n + (i.fact?.amount ?? 0), 0) : null;
    return { items, available, amount, count: rows.length, estimated: items.some((i) => i.fact?.estimated) };
  };
}
