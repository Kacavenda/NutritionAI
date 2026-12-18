import type { Goals } from './journal';
import type { NutrientName } from './nutrientNames';
import type { NutrientValues } from './supplements';

// Amounts are in the units defined in nutrientNames. These are reference
// intakes for adults, never supplement doses. Don't infer sex from a name.
const efsa = 'https://www.efsa.europa.eu/sites/default/files/2017_09_DRVs_summary_report.pdf';
const eu = 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A32011R1169';
const sources = {
  manual: ['', ''],
  efsa: ['EFSA · Referentni unosi', efsa],
  label: ['EU · Referentne vrednosti na deklaracijama', eu + '#page=44'],
  rae: [
    'FDA · Vitamin A u µg RAE',
    'https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels',
  ],
  sodium: [
    'EFSA · Natrijum',
    'https://www.efsa.europa.eu/en/press/news/updating-drvs-job-done-after-10-years-and-34-nutrients',
  ],
  chloride: ['EFSA · Hlorid', 'https://pubmed.ncbi.nlm.nih.gov/32626426/'],
  fluoride: [
    'EFSA · Fluorid, 2025',
    'https://www.efsa.europa.eu/en/news/fluoride-safety-updated-intake-levels-all-ages',
  ],
  vitaminK: ['EFSA · Vitamin K', efsa + '#page=69'],
} as const;
type Source = keyof typeof sources;
export type GoalInputs = {
  age: number | null;
  heightCm: number | null;
  morningKg: number | null;
  macros: Goals;
  overrides?: NutrientValues;
};
type Base = { amount: number | null; source: Source; note?: string };
const reference = (amount: number, source: Source = 'efsa', note?: string): Base => ({
  amount,
  source,
  note,
});
const label = (amount: number) => reference(amount, 'label');

// EFSA summary tables 5, 7, 9, 11. Use sex-independent EU label values
// where the profile lacks the inputs for the more specific DRV (e.g. sex,
// phytate intake). The database expresses vitamin A in RAE, not EU RE.
const fixed: Partial<Record<NutrientName, Base>> = {
  Kalijum: reference(3500),
  Natrijum: reference(
    2000,
    'sodium',
    'Referenca za ukupni unos natrijuma. Ne treba dodavati so radi dostizanja procenta.',
  ),
  Magnezijum: label(375),
  Gvožđe: label(14),
  Cink: label(10),
  Fosfor: reference(550),
  Selen: reference(70),
  Bakar: label(1),
  Mangan: reference(3),
  Jod: reference(150),
  Hrom: label(40),
  Molibden: reference(65),
  Hlorid: reference(3100, 'chloride'),
  Fluorid: reference(
    3.3,
    'fluoride',
    'Procenat prati bezbednosnu vrednost za sve izvore, uključujući progutanu pastu za zube. Ne pokušavaj da je dostigneš.',
  ),
  'Vitamin A': reference(900, 'rae'),
  'Vitamin B2': reference(1.6),
  'Vitamin B5': reference(5),
  'Vitamin B6': label(1.4),
  'Vitamin B7': reference(40),
  'Vitamin B9': reference(330),
  'Vitamin B12': reference(4),
  'Vitamin C': label(80),
  'Vitamin D': reference(15, 'efsa', 'Vrednost za minimalno stvaranje vitamina D u koži.'),
  'Vitamin E': label(12),
  'Vitamin K2': {
    amount: null,
    source: 'vitaminK',
    note: 'EFSA nema zasebnu referentnu vrednost za K2. Za procenat možeš postaviti lični cilj.',
  },
};
function positive(n: number | null | undefined): n is number {
  return n != null && Number.isFinite(n) && n > 0;
}
function energyReference(name: 'Vitamin B1' | 'Vitamin B3', goals: Goals): Base {
  const { energy, protein, carbs, fat } = goals;
  // Only use the plan, never today's partial intake. EU 1169/2011 Annex XIV.
  const explicit = positive(energy);
  const kcal = explicit
    ? energy
    : positive(protein) && positive(carbs) && positive(fat)
      ? 4 * (protein + carbs) + 9 * fat
      : null;
  if (!positive(kcal)) return label(name === 'Vitamin B1' ? 1.1 : 16);
  const rate = name === 'Vitamin B1' ? 0.1 : 1.6;
  const amount = Math.round(kcal * 0.004184 * rate * 100) / 100;
  if (!positive(amount)) return label(name === 'Vitamin B1' ? 1.1 : 16);
  const basis = explicit ? 'kalorijskog cilja' : 'ciljeva za proteine, ugljene hidrate i masti';
  const factor = name === 'Vitamin B1' ? '0,1 mg/MJ' : '1,6 mg NE/MJ';
  return reference(
    amount,
    'efsa',
    'Procena iz ' +
      basis +
      ' (' +
      Math.round(kcal) +
      ' kcal) uz ' +
      factor +
      '. Planirana energija može se razlikovati od stvarnih potreba.',
  );
}

function baseline(name: NutrientName, { age, heightCm, morningKg, macros }: GoalInputs): Base {
  switch (name) {
    case 'Kalcijum':
      if (!positive(age) || age < 18) return label(800);
      return reference(
        age < 25 ? 1000 : 950,
        'efsa',
        age < 25 ? 'Za uzrast od 18 do 24 godine.' : 'Za uzrast od 25 godina nadalje.',
      );
    case 'Vitamin B1':
    case 'Vitamin B3':
      return energyReference(name, macros);
    case 'Vitamin K1': {
      // EFSA derives the adult population AI from 1 µg/kg. Reference weight
      // is used only when no morning measurement is available, never logged.
      if (positive(morningKg))
        return reference(
          Math.round(morningKg * 10) / 10,
          'vitaminK',
          'Procena po poslednjoj jutarnjoj težini do izabranog dana, 1 µg po kilogramu.',
        );
      if (positive(heightCm) && heightCm >= 100 && heightCm <= 250)
        return reference(
          Math.round(22 * (heightCm / 100) ** 2 * 10) / 10,
          'vitaminK',
          'Bez jutarnje težine koristimo procenu od 1 µg/kg za visinu iz profila i referentni BMI 22.',
        );
      return reference(70, 'vitaminK', 'Opšta vrednost za odrasle dok nema jutarnje težine ili visine.');
    }
    default:
      return (
        fixed[name] ?? {
          amount: null,
          source: 'manual',
          note: 'Prikazan je zbir poznatih vrednosti. Po želji možeš da postaviš lični cilj.',
        }
      );
  }
}

export function dailyGoal(name: NutrientName, inputs: GoalInputs) {
  const base = baseline(name, inputs);
  const custom = inputs.overrides?.[name];
  const personal = positive(custom);
  const value = personal ? custom : base.amount;
  const [source, url] = sources[base.source];
  const note =
    base.note ??
    (base.source === 'label' || base.source === 'rae'
      ? 'Opšta referentna vrednost za deklaracije.'
      : 'Referentni dnevni unos za odrasle.');
  const label = personal
    ? 'Lični cilj'
    : name === 'Fluorid'
      ? 'Bezbednosna vrednost'
      : base.amount === null
        ? 'Bez zasebnog cilja'
        : 'Osnovni cilj';
  return { value, base: base.amount, personal, source, url, note, label };
}
export type DailyGoal = ReturnType<typeof dailyGoal>;

// A day without any entries starts at zero recorded progress. Once something
// was logged but its amounts are unknown, no percentage can be inferred.
export function dailyProgress(amount: number | null, goal: number | null, count = 1) {
  const known = amount ?? (count === 0 ? 0 : null);
  if (known === null || !Number.isFinite(known) || known < 0 || !positive(goal)) return null;
  const fraction = Math.min(1, known / goal);
  const percent = fraction === 1 ? 100 : Math.min(99, Math.round(100 * fraction));
  const text = percent === 0 && known > 0 ? '<1%' : percent + '%';
  return { fraction, text, above: known > goal };
}
