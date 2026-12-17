// Display keys are also the existing local favorites. Vitamin K is retained
// as a legacy favorite and resolved to the specific K1 measurement below.
export const definitions = {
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
export type NutrientName = keyof typeof definitions;
export const nutrientList = Object.keys(definitions) as NutrientName[];
export function asNutrient(name: string | undefined) {
  return name === 'Vitamin K' ? 'Vitamin K1' : nutrientList.find((n) => n === name);
}
export const favoritesFor = (names: string[]) =>
  [...new Set(names.flatMap((n) => asNutrient(n) ?? []))].slice(0, 3);
export const unitFor = (name: NutrientName) => definitions[name][1];
export function microNumber(value: number) {
  if (value > 0 && value < 0.001) return '<0,001';
  return new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 3 }).format(value);
}
export function microText(name: NutrientName, amount: number | null) {
  return amount === null ? 'Nepoznato' : microNumber(amount) + ' ' + unitFor(name);
}
export const forms: Partial<Record<NutrientName, string>> = {
  'Vitamin A': 'Izražen kao ekvivalent aktivnosti retinola (RAE).',
  'Vitamin B9': 'Izražen kao ekvivalent folata iz ishrane (DFE).',
  'Vitamin K1': 'Prikazan je filohinon (K1).',
  'Vitamin K2': 'Prikazan je samo oblik MK-4. Za ostale oblike K2 nemamo podatke.',
};
