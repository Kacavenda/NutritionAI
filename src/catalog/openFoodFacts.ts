import { z } from 'zod';
import { retailCode, type Basis, type LabelText } from './personal';

const product = z.object({
  code: z.string().optional(),
  product_name: z.string().optional(),
  product_name_sr: z.string().optional(),
  product_name_en: z.string().optional(),
  quantity: z.string().optional(),
  product_quantity_unit: z.string().optional(),
  nutriments: z.record(z.string(), z.unknown()).nullish(),
});

export type Lookup = { name: string; fields: LabelText; basis?: Basis };
export function readPublicProduct(raw: unknown, code: string): Lookup | null {
  const response = z.object({ status: z.string(), product: product.optional() }).safeParse(raw);
  if (!response.success || !['success', 'success_with_warnings'].includes(response.data.status)) return null;
  const p = response.data.product;
  if (!p || (p.code && retailCode(p.code) !== code)) return null;
  const name = [p.product_name_sr, p.product_name, p.product_name_en].find((s) => s?.trim())?.trim();
  if (!name) return null;
  const per100 = (id: string) => {
    const v = p.nutriments?.[id + '_100g'];
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? String(v) : '';
  };
  // OFF uses *_100g for both weight and volume. Never infer a drink from its name.
  const pack = (p.product_quantity_unit || p.quantity || '').trim().toLowerCase();
  const basis = /(?:^|[\d\s])(?:ml|cl|l)$/.test(pack)
    ? '100ml'
    : /(?:^|[\d\s])(?:kg|g)$/.test(pack)
      ? '100g'
      : undefined;
  return {
    name: name.slice(0, 120),
    basis,
    fields: {
      energy: per100('energy-kcal'),
      protein: per100('proteins'),
      carbs: per100('carbohydrates'),
      fat: per100('fat'),
      sugar: per100('sugars'),
      salt: per100('salt'),
    },
  };
}

export async function publicProduct(code: string, signal: AbortSignal) {
  if (!code || retailCode(code) !== code) throw Error('Proveri barkod.');
  const fields =
    'code,product_name,product_name_sr,product_name_en,quantity,product_quantity_unit,nutriments';
  const res = await fetch('https://world.openfoodfacts.org/api/v3/product/' + code + '?fields=' + fields, {
    signal,
    credentials: 'omit',
    headers: { 'User-Agent': 'NutritionAI/0.1.0 (nutritionai://scan)', Accept: 'application/json' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw Error('Nije uspela pretraga.');
  return readPublicProduct(await res.json(), code);
}
