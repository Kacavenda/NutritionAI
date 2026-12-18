import type { Goals } from './journal';

export type Ratios = [number, number, number];
export type MacroIndex = 0 | 1 | 2;
export const bounds = [
  [10, 35],
  [45, 65],
  [20, 35],
] as const;
export type Measures = {
  cm: string;
  kg: string;
  age: string;
  sex: '' | 'male' | 'female';
  activity: 0 | 1 | 2 | 3 | null;
  aim: 'lose' | 'maintain' | 'gain';
};
export type Suggestion = { energy: number; ratios: Ratios };

// DRI 2023, EER for non-pregnant, non-lactating adults 19+, by activity category.
// https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
const coefficients = {
  male: [
    [753.07, 6.5, 14.1],
    [581.47, 8.3, 14.94],
    [1004.82, 6.52, 15.91],
    [-517.88, 15.61, 19.11],
  ],
  female: [
    [584.9, 5.72, 11.71],
    [575.77, 6.6, 12.14],
    [710.25, 6.54, 12.34],
    [511.83, 9.07, 12.56],
  ],
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
function parse(value: string) {
  const s = value.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
export function estimate(input: Measures) {
  const { sex, activity, aim } = input;
  const [height, weight, age] = [input.cm, input.kg, input.age].map(parse);
  if (!input.cm || !input.kg || !input.age || !sex || activity === null)
    return { error: 'Popuni mere i izaberi pol i aktivnost.' } as const;
  if (!Number.isInteger(age) || age < 19 || age > 100)
    return { error: 'Kalkulator je za uzrast od 19 do 100 godina.' } as const;
  if (!(height >= 120 && height <= 230 && weight >= 30 && weight <= 300))
    return { error: 'Proveri visinu (120–230 cm) i kilažu (30–300 kg).' } as const;
  const [offset, h, w] = coefficients[sex][activity];
  const maintenance = Math.round(offset - (sex === 'male' ? 10.83 : 7.01) * age + h * height + w * weight);
  // Product defaults. EER estimates maintenance only.
  const delta = { lose: -1, maintain: 0, gain: 1 }[aim] * Math.min(300, Math.round(maintenance * 0.1));
  const energy = maintenance + delta;
  if (weight / (height / 100) ** 2 < 18.5 || energy < 1200)
    return { error: 'Za ove mere potraži individualni savet stručnjaka.' } as const;
  return { maintenance, delta, energy, ratios: initialRatios(energy, weight) };
}

export function initialRatios(energy: number, weight?: number): Ratios {
  const protein = weight ? clamp(Math.round((1.6 * weight * 400) / energy), 15, 30) : 20;
  const fat = Math.min(28, 55 - protein);
  return [protein, 100 - protein - fat, fat];
}

// Move the preferred counterpart first, then use the third macro at a bound.
// Adult AMDR: https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html
export function adjust(current: Ratios, index: MacroIndex, to: number): Ratios {
  const next: Ratios = [...current];
  const target = clamp(Math.round(to), bounds[index][0], bounds[index][1]);
  let left = target - current[index];
  for (const i of (
    [
      [1, 2],
      [2, 0],
      [1, 0],
    ] as const
  )[index]) {
    next[i] = clamp(current[i] - left, bounds[i][0], bounds[i][1]);
    left -= current[i] - next[i];
  }
  next[index] = target - left;
  return next;
}
export function macroGoals(kcal: number, [p, c, f]: Ratios): Goals {
  return {
    energy: kcal,
    protein: Math.round((kcal * p) / 40) / 10,
    carbs: Math.round((kcal * c) / 40) / 10,
    fat: Math.round((kcal * f) / 90) / 10,
    fluids: null,
  };
}

export function distribute({ energy, ratios }: Suggestion, count: number) {
  // A type with no days has zero weekly weight. Still give it a target for one-off overrides.
  const step = Math.max(
    0,
    Math.min(57, Math.round((energy * 0.12) / 7), count ? Math.floor((energy - 1200) / count) : Infinity),
  );
  return {
    base: macroGoals(energy, ratios),
    train: macroGoals(energy + step * (7 - count), ratios),
    rest: macroGoals(energy - step * count, ratios),
    spread: step * 7,
  };
}
