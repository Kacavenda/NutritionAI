import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  blank,
  buildCatalog,
  emptyCatalog,
  pastedLabel,
  productFromLabel,
  register,
  retailCode,
  savedCatalog,
} from '../src/catalog/personal';
import { readPublicProduct } from '../src/catalog/openFoodFacts';
import { catalogDraft, foods } from '../src/catalog/foods';
import { intakeFacts, microDiary } from '../src/domain/micronutrients';
import { buildEntry, draftFor } from '../src/domain/journal';
import { dailySummary } from '../src/domain/summary';
const barcode = '2000000012148';
const name = 'Magična čokoladica';
const label = { energy: '410', fat: '20', carbs: '45', protein: '10', sugar: '30', salt: '0,4' };
const make = () => productFromLabel(randomUUID(), name, '100g', label);
test('EAN/UPC checksums, spacing and iOS UPC-A equivalence', () => {
  assert.equal(retailCode(' 200 0000 012148 '), barcode);
  assert.equal(retailCode('036000291452'), '0036000291452');
  assert.equal(retailCode('96385074'), '96385074');
  for (const code of ['00000000', '2000000012147', '1234', 'abc' + barcode, 'https://example.com'])
    assert.equal(retailCode(code), '');
});
test('same milk by code and Cyrillic name, no duplicates or silent reassignment', () => {
  const milk = 'Moja Kravica mleko 1,5%';
  const { next, id } = register(emptyCatalog, barcode, 'МОЈА КРАВИЦА млеко 1.5 %');
  const catalog = buildCatalog(next);
  assert.equal(catalog.resolve(id)?.[0], milk);
  assert.equal(catalog.foods[catalog.forCode(barcode)][0], milk);
  assert.ok(catalog.findFoods('млеко').length > 3);
  assert.equal(catalog.foods.length, foods.length);
  assert.equal(next.products.length, 0);
  assert.throws(() => register(next, barcode, 'Banana'));
  assert.throws(() => register(next, barcode, milk, { ...make(), name: milk }));
});
test('personal product end to end after reload, fractions, salt, sugar and unknowns', () => {
  const { next, id } = register(emptyCatalog, barcode, name, make());
  const restored = savedCatalog.parse(JSON.parse(JSON.stringify(next)));
  const c = buildCatalog(restored);
  assert.equal(c.findFoods('мaгична чоколадица')[0], c.forCode(barcode));
  assert.equal(c.findFoods('magicna', 'beverage').length, 0);
  assert.equal(c.resolve(id)?.[0], name);
  assert.equal(c.resolve(String(foods.length)), undefined);
  const row = buildEntry(catalogDraft(c.resolve(id)!, draftFor(), '50'), randomUUID());
  assert.equal(row.energy_kcal, 205);
  const total = microDiary([row], row.local_date, row.local_date, [], restored.products);
  assert.equal(total('Šećeri').amount, 15);
  assert.equal(total('So').amount, 0.2);
  assert.equal(total('Natrijum').amount, 80);
  assert.equal(total('Kalijum').amount, null);
  assert.equal(intakeFacts({ ...row, created_at: '2000-01-01T00:00:00Z' }, restored.products).So, undefined);
  assert.throws(() => register(restored, '', name, make()));
  assert.throws(() => productFromLabel(randomUUID(), '  ', '100ml', label));
  assert.throws(() => productFromLabel(randomUUID(), 'x', '100g', { ...label, sugar: '46' }));
  assert.throws(() => productFromLabel(randomUUID(), 'x', '100g', blank));
});
test('personal beverage with no barcode and no sugar field counts once for fluids', () => {
  const p = productFromLabel(randomUUID(), 'Novi napitak', '100ml', { ...blank, energy: '50', salt: '0' });
  const { next, id } = register(emptyCatalog, '', p.name, p);
  const catalog = buildCatalog(next);
  const row = buildEntry(catalogDraft(catalog.resolve(id)!, draftFor(), '200'), randomUUID());
  assert.equal(row.energy_kcal, 100);
  assert.equal(dailySummary([row], row.local_date).fluidMl, 200);
  assert.equal(intakeFacts(row, next.products).So?.amount, 0);
  assert.equal(intakeFacts(row, next.products)['Šećeri'], undefined);
});
test('pasted decimals and kJ/kcal, gram/ml separation and ambiguous rows', () => {
  const text =
    'Na 100 ml\nEnergija: 180 kJ / 43 kcal\nProteini 3 g\nMasti 1,5 g\nUgljeni hidrati 4,5 g\nod kojih šećeri 4.5 g\nSo 0,12 g';
  assert.deepEqual(pastedLabel(text), {
    basis: '100ml',
    fields: { energy: '43', protein: '3', fat: '1.5', carbs: '4.5', sugar: '4.5', salt: '0.12' },
  });
  assert.equal(pastedLabel(text + '\nSo 1 g').fields.salt, '');
  assert.equal(pastedLabel('100 g\nMasti 0 g\nSo <0,1 g').fields.salt, '');
  assert.throws(() => pastedLabel(text + '\n100 g'));
  assert.throws(() => pastedLabel('Proteini 100 g'));
  assert.equal(pastedLabel('100 ml\nUgljeni hidrati 100 g').basis, '100ml');
  assert.throws(() => pastedLabel('100 g\nSo 100 mg\nMasti -2 g'));
});
test('public match needs a matching code, no guessing missing calories, basis or salt', () => {
  const product = {
    code: barcode,
    product_name: 'A',
    product_name_sr: 'Test',
    nutriments: { proteins_100g: 2, sugars_100g: 0, energy_100g: 450 },
  };
  const r = readPublicProduct({ status: 'success', product }, barcode);
  assert.equal(r?.name, 'Test');
  assert.equal(r?.basis, undefined);
  assert.deepEqual(r?.fields, { ...blank, protein: '2', sugar: '0' });
  assert.equal(
    readPublicProduct({ status: 'success', product: { ...product, quantity: '330 ml' } }, barcode)?.basis,
    '100ml',
  );
  assert.equal(readPublicProduct({ status: 'success', product }, '96385074'), null);
  assert.equal(readPublicProduct({ status: 'failure' }, barcode), null);
});
