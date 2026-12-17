import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { foods, findFoods, amountFor, byPiece, catalogDraft, isDrink, portionFor } from '../src/catalog/foods';
import { buildEntry, draftFor } from '../src/domain/journal';
import { dailySummary, localDate } from '../src/domain/summary';

const get = (term: string) => {
  const food = foods[findFoods(term)[0]];
  assert.ok(food, term);
  return food;
};

test('Serbian titles, legacy search, both scripts and flavor aliases', () => {
  assert.equal(new Set(foods.map(([name]) => name)).size, foods.length);
  for (const [alias, title] of [
    ['riža', 'Beli pirinač'], ['ovsene', 'Ovsene'], ['zobene', 'Ovsene pahuljice'], ['grah', 'Pasulj'],
    ['mrkva', 'Šargarepa'], ['rajcica', 'Paradajz'], ['cvjetača', 'Karfiol'], ['pastrva', 'Pastrmka'],
    ['цело јаје', 'Celo jaje'], ['belo meso', 'Pileće belo meso'], ['бели монстер', 'Monster Energy Ultra White'],
    ['monster zero sugar white', 'Monster Energy Ultra White'], ['Kola', 'Coca-Cola Original'],
    ['кока кола зиро', 'Coca-Cola Zero Sugar'], ['zbregov oreo', '’z bregov Protein šejk keks'],
    ['pavere', 'Powerade'], ['ПИРИНАЧ', 'Beli pirinač'],
  ]) assert.ok(get(alias)[0].startsWith(title), alias + ': ' + get(alias)[0]);
  assert.equal(get('monster ultra white'), get('monster zero sugar white'));
  assert.notEqual(get('monster energy zero sugar original'), get('monster ultra white'));
  assert.equal(findFoods('Monster', 'food').length, 0);
  assert.ok(findFoods('monster','beverage').length >= 8);
  assert.ok(findFoods('aqua viva sport','beverage').length >= 4);
  assert.ok(findFoods('Powerade', 'beverage').length >= 4);
});

test('new drinks have Serbian sources and at least 50 fully populated nutrition panels', () => {
  const added = foods.slice(233).filter(isDrink);
  assert.ok(added.every(f => f[6]?.links?.some(url => /\.rs\/|coca-cola\.com\/rs\//i.test(url))));
  assert.ok(added.filter(f => f[6]?.source === 'label' && !f.slice(2,6).includes(null)).length >= 50);
  for (const f of foods) {
    const n = amountFor(f);
    const draft = catalogDraft(f, draftFor(), String(n));
    const entry = buildEntry(draft, randomUUID());
    const m = portionFor(f,n);
    assert.deepEqual([entry.energy_kcal, entry.protein_g, entry.carbs_g, entry.fat_g],
      [m.energy, m.protein, m.carbs, m.fat], f[0]);
    assert.equal(entry.unit, isDrink(f) ? 'ml' : byPiece(f) ? 'portion' : 'g');
    assert.equal(entry.fluid_ml, isDrink(f) ? n : 0);
    assert.equal(entry.plain_water_ml, f[6]?.source === 'water' ? n : 0);
    if (entry.source === 'label') assert.ok(f[6]?.links?.length);
  }
});
test('single intake handles plain water, sports drink, milk and protein, unknowns stay null', () => {
  const log = (title: string, n: string) => buildEntry(catalogDraft(get(title),draftFor(),n),randomUUID());
  const milk = log('Moja Kravica sveže mleko', '250');
  const shake = log('zbregov keks','300');
  const water = log('Rosa negazirana', '500');
  const sport = log('Aqua viva breskva','750');
  const s = dailySummary([milk, shake, water, sport, milk], localDate());
  assert.equal(s.fluidMl, 1800);
  assert.equal(s.waterMl, 500);
  assert.equal(s.energy.known, 137.5 + 192 + 105);
  assert.equal(shake.protein_g, 30);
  assert.equal(log('Belo meso','200').fluid_ml, 0);
  assert.equal(log('Celo jaje','2').energy_kcal,122);
  assert.equal(log('Supa (nepoznata vrsta)','100').energy_kcal, null);
  assert.equal(log('Powerade Mango','500').energy_kcal, null);
  assert.equal(log('Powerade Mango','500').plain_water_ml, 0);
  assert.equal(log('Aqua Viva Sport BCAA', '375,5').fluid_ml, 375.5);
});
