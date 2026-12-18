// Display keys are also the existing local favorites. Vitamin K is retained
// as a legacy favorite and resolved to the specific K1 measurement below.
const micros = {
  Kalijum: [306, 'mg'],
  Natrijum: [307, 'mg'],
  Magnezijum: [304, 'mg'],
  Kalcijum: [301, 'mg'],
  Gvožđe: [303, 'mg'],
  Cink: [309, 'mg'],
  Fosfor: [305, 'mg'],
  Selen: [317, 'µg'],
  Bakar: [312, 'mg'],
  Mangan: [315, 'mg'],
  Jod: [null, 'µg'],
  Hrom: [null, 'µg'],
  Molibden: [null, 'µg'],
  Hlorid: [null, 'mg'],
  Fluorid: [313, 'mg'],
  'Vitamin A': [320, 'µg'],
  'Vitamin B1': [404, 'mg'],
  'Vitamin B2': [405, 'mg'],
  'Vitamin B3': [406, 'mg'],
  'Vitamin B5': [410, 'mg'],
  'Vitamin B6': [415, 'mg'],
  'Vitamin B7': [null, 'µg'],
  'Vitamin B9': [435, 'µg'],
  'Vitamin B12': [418, 'µg'],
  'Vitamin C': [401, 'mg'],
  'Vitamin D': [328, 'µg'],
  'Vitamin E': [323, 'mg'],
  'Vitamin K1': [430, 'µg'],
  'Vitamin K2': [428, 'µg'],
} as const;
const additional = {
  Vlakna: [291, 'g'],
  Šećeri: [269, 'g'],
  So: [null, 'g'],
  Kofein: [262, 'mg'],
  'Zasićene masti': [606, 'g'],
  'Mononezasićene masti': [645, 'g'],
  'Polinezasićene masti': [646, 'g'],
  'Trans masti': [605, 'g'],
  Holesterol: [601, 'mg'],
  Holin: [421, 'mg'],
  EPA: [629, 'mg'],
  DHA: [621, 'mg'],
} as const;
// Active ingredients are reported separately, never added to their parent compounds.
const ingredients = {
  'L-leucin': [null, 'g'],
  'L-izoleucin': [null, 'g'],
  'L-valin': [null, 'g'],
  'L-glutamin': [null, 'g'],
  'L-citrulin': [null, 'g'],
  'Holin bitartrat': [null, 'mg'],
  'Omega-3': [null, 'mg'],
  'Koenzim Q10': [null, 'mg'],
  'Hidrolizat kolagena': [null, 'mg'],
  'Hijaluronska kiselina': [null, 'mg'],
  Energija: [null, 'kcal'],
  Proteini: [null, 'g'],
  'Ugljeni hidrati': [null, 'g'],
  Masti: [null, 'g'],
  'Kreatin monohidrat': [null, 'g'],
  Kreatin: [null, 'g'],
  'Riblje ulje': [null, 'mg'],
  'Citrulin malat': [null, 'g'],
  'Beta-alanin': [null, 'g'],
  Taurin: [null, 'mg'],
  Triptofan: [null, 'mg'],
  'Folna kiselina': [null, 'µg'],
  'Magnezijum bisglicinat': [null, 'mg'],
  'N-acetilcistein': [null, 'mg'],
  'Ekstrakt tribulusa': [null, 'mg'],
  Saponini: [null, 'mg'],
  'Ekstrakt ašvagande': [null, 'mg'],
  Vitanolidi: [null, 'mg'],
  Melatonin: [null, 'mg'],
  PABA: [null, 'mg'],
  Inozitol: [null, 'mg'],
} as const;
export const definitions = { ...micros, ...additional, ...ingredients };
export type NutrientName = keyof typeof definitions;
export const nutrientList = Object.keys(micros) as NutrientName[];
export const nutritionList = [...nutrientList, ...Object.keys(additional)] as NutrientName[];
export const trackedList = Object.keys(definitions) as NutrientName[];
export function asNutrient(name: string | undefined) {
  return name === 'Vitamin K' ? 'Vitamin K1' : trackedList.find((n) => n === name);
}
export const favoritesFor = (names: string[], exclude: NutrientName[] = []) =>
  [...new Set(names.flatMap((n) => asNutrient(n) ?? []))].filter((n) => !exclude.includes(n)).slice(0, 3);

export function favoriteGroups({
  favorites,
  extraFavorites = [],
}: {
  favorites: string[];
  extraFavorites?: string[];
}) {
  const main = favoritesFor(favorites);
  return [main, favoritesFor(extraFavorites, main)];
}
export const unitFor = (name: NutrientName) => definitions[name][1];
export function microNumber(value: number) {
  if (value > 0 && value < 0.001) return '<0,001';
  return new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 3 }).format(value);
}
export function microText(name: NutrientName, amount: number | null) {
  return amount === null ? 'Nepoznato' : microNumber(amount) + ' ' + unitFor(name);
}
export const forms: Partial<Record<NutrientName, string>> = {
  Šećeri: 'Ukupni šećeri, uključujući prirodno prisutne.',
  So: 'Ako je poznat samo natrijum, prikazujemo ekvivalent soli (natrijum u gramima × 2,5).',
  'Folna kiselina': 'Sa deklaracije. Vodi se zasebno od folata u DFE.',
  'Vitamin A': 'Izražen kao ekvivalent aktivnosti retinola (RAE).',
  'Vitamin B3':
    'Cilj je u ekvivalentima niacina (NE). Zbir prikazuje poznat niacin bez doprinosa triptofana.',
  'Vitamin B9': 'Izražen kao ekvivalent folata iz ishrane (DFE).',
  'Vitamin K1': 'Prikazan je filohinon (K1).',
  'Vitamin K2':
    'Za hranu iz USDA baze pratimo samo oblik MK-4. Zbir uključuje i K2 iz suplemenata, na primer MK-7.',
};
