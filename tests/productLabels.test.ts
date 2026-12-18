import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { foods, catalogDraft, isDrink, byPiece } from '../src/catalog/foods';
import { labelFacts } from '../src/catalog/labelFacts';
import { findProducts, products, productById, matchProduct } from '../src/catalog/supplementProducts';
import { buildEntry, draftFor, EMPTY_GOALS } from '../src/domain/journal';
import { intakeFacts, microDiary } from '../src/domain/micronutrients';
import { dailyGoal } from '../src/domain/microGoals';
import { asNutrient, nutrientList, unitFor, favoriteGroups } from '../src/domain/nutrientNames';
import { convertDose, doseValues, recordDose, type Routine } from '../src/domain/supplements';
import { dailySummary } from '../src/domain/summary';
const date = '2026-10-14';
const entry = (name: string, value = '100') =>
  buildEntry(catalogDraft(foods.find((f) => f[0] === name)!, draftFor(undefined, date), value), randomUUID());
const close = (a: number | undefined, b: number) =>
  assert.ok(a != null && Math.abs(a - b) < 1e-6, String(a) + ' != ' + b);
function reminder(id: string): Routine {
  const p = productById(id)!;
  return {
    id: randomUUID(),
    productId: p.id,
    name: p.name,
    unit: p.unit,
    basis: p.basis,
    quantity: 2,
    values: { ...p.values },
    notify: false,
    time: '09:00',
  };
}
test('named products have unique versions, HTTPS references, supported units and searchable labels', () => {
  assert.ok(products.length >= 40);
  assert.equal(new Set(products.map((p) => p.id)).size, products.length);
  assert.equal(new Set(products.map((p) => p.name)).size, products.length);
  for (const p of products) {
    assert.ok(p.name.length <= 100 && p.basis > 0 && Object.keys(p.values).length);
    assert.equal(new URL(p.url).protocol, 'https:');
    assert.ok(findProducts(p.name).includes(p));
    assert.equal(matchProduct(p.id, reminder(p.id)), p);
    for (const [k, v] of Object.entries(p.values)) {
      const key = asNutrient(k);
      assert.ok(key && unitFor(key));
      close(doseValues(p, p.basis)[key], v);
    }
  }
  for (const term of [
    'креатин',
    'preworkout',
    'omega3',
    'omega-3',
    'whey',
    'kalijum',
    'magnezijum bisglicinat',
    'витамин к2',
    'cink',
    'multivitamini',
    'vitamin d3',
    'elektroliti',
  ])
    assert.ok(findProducts(term).length, term);
});
test('two tablets from a three-tablet label and changes to a reminder never rewrite history', () => {
  const r = reminder('ov-electro-v1');
  const { doses } = recordDose([r], [], r, date, 2);
  const totals = microDiary([], date, date, [...doses, ...doses]);
  close(totals('Magnezijum').amount!, 100);
  close(totals('Kalijum').amount!, 200);
  close(totals('So').amount!, (208 * 2) / 3 / 400);
  assert.equal(totals('Kalijum').items[0].fact?.url, productById(r.productId)?.url);
  assert.equal(totals('Kalijum').count, 1);
  r.values!.Kalijum = 800;
  assert.equal(matchProduct(r.productId, r), undefined);
  assert.equal(microDiary([], date, date, doses)('Kalijum').amount, 200);
  assert.equal(
    microDiary([], date, date, recordDose([], doses, doses[0], date, 1).doses)('Kalijum').amount,
    100,
  );
  assert.equal(recordDose([], doses, r, date, null).doses.length, 0);
  assert.throws(() => recordDose([], [], r, date, 0));
});
test('known UK pre-workout, coffee shake and milk protein add to the same totals only once', () => {
  const r = reminder('abe-candy-uk-v1');
  const coffee = entry('Imlek Impact Protein šejk kafa i keks 300 ml', '300');
  const { doses } = recordDose([r], [], r, date, 6.25);
  const whey = reminder('the-hydro-v1');
  const full = recordDose([whey], doses, whey, date, 28).doses;
  const sum = microDiary([coffee, coffee], date, date, full);
  close(sum('Kofein').amount!, 190);
  close(sum('Vitamin B3').amount!, 25);
  close(sum('Kreatin monohidrat').amount!, 1.5);
  close(sum('Proteini').amount!, 30 + 85.6 * 0.28);
  const summary = dailySummary([coffee, coffee], date, [...full, ...full]);
  close(summary.energy.known, 177 + 0.9 + 395.8 * 0.28);
  close(summary.protein.known, sum('Proteini').amount!);
  assert.equal(summary.fluidMl, 300);
  assert.equal(summary.count, 3);
  assert.equal(
    dailySummary(
      [],
      date,
      doses.map((d) => ({ ...d, date: '2026-10-15' })),
    ).count,
    0,
  );
  assert.equal(dailySummary([], date, recordDose([], [], reminder('ov-mg-v1'), date, 2).doses).count, 0);
  assert.equal(dailySummary([], date, recordDose([], doses, r, date, null).doses).energy.known, 0);
});
test('MK-4 in food and MK-7 from a specific product contribute to K2 once, K1 stays separate', () => {
  const r = reminder('terra-k-v1');
  const { doses } = recordDose([], [], r, date, 1);
  const sum = microDiary([entry('Pileće belo meso bez kože', '150')], date, date, doses);
  close(sum('Vitamin K2').amount!, 112.6);
  close(sum('Vitamin K1').amount!, 0);
  assert.equal(sum('Vitamin K2').available, 2);
});
test('unknowns, zeros, partial profiles, salt conversion, units and measured amounts', () => {
  assert.deepEqual(intakeFacts(entry('KFC obrok (nepoznat sastav)')), {});
  assert.deepEqual(intakeFacts(entry('Magnezijum bisglicinat', '2')), {});
  assert.deepEqual(intakeFacts(entry('ABE Ultimate Pre-Workout Candy Ice Blast', '12.5')), {});
  assert.equal(intakeFacts(entry('Voda', '250')).Magnezijum, undefined);
  assert.equal(intakeFacts(entry('Voda', '250')).Kofein?.amount, 0);
  const soda = entry('Coca-Cola Original Taste', '330');
  const facts = intakeFacts(soda);
  close(facts.Kofein?.amount, 32);
  close(facts['Šećeri']?.amount, 35.64);
  assert.equal(facts.Kofein?.estimated, true);
  assert.equal(facts['Šećeri']?.estimated, false);
  assert.deepEqual(intakeFacts({ ...soda, unit: 'g' }), {});
  const sport = intakeFacts(entry('Powerade Mountain Blast', '500'));
  close(sport.So?.amount, 0.66);
  close(sport.Natrijum?.amount, 264);
  close(sport['Šećeri']?.amount, 20);
  const milk = intakeFacts(entry('Moja Kravica mleko 1,5%', '250'));
  close(milk.So?.amount, 0.3);
  close(milk.Natrijum?.amount, 120);
  close(intakeFacts(entry('Celo jaje (M)', '2')).Jod?.amount, 44);
  close(intakeFacts(entry('Bakalar')).DHA?.amount, 120);
  close(intakeFacts(entry('Banana', '150')).Vlakna?.amount, 3.9);
  close(intakeFacts(entry('Red Bull Energy Drink Original', '250')).Kofein?.amount, 80);
  close(intakeFacts(entry('Espreso bez šećera', '30')).Kofein?.amount, (212 * 30 * 236.8) / 236.588 / 100);
  close(
    intakeFacts(entry('Sok od pomorandže, sveže ceđen', '250'))['Šećeri']?.amount,
    (8.4 * 2.5 * 248) / 236.588,
  );
});
test('catalog label names and units resolve exactly, quantity scales and missing values are retained', () => {
  for (const [name, labels] of Object.entries(labelFacts)) {
    const food = foods.find((f) => f[0] === name);
    assert.ok(food, name);
    for (const l of labels) {
      assert.ok(l.basis > 0 && l.url.startsWith('https://'));
      assert.equal(l.unit, isDrink(food) ? 'ml' : 'g');
      for (const [n, v] of Object.entries(l.values)) {
        assert.ok(asNutrient(n) && Number.isFinite(v) && v >= 0, n);
      }
    }
  }
  let known = 0;
  for (const food of foods) {
    const single = entry(food[0], byPiece(food) ? '1' : '100');
    const facts = intakeFacts(single);
    if (nutrientList.some((n) => facts[n])) known++;
    const twice = intakeFacts({ ...single, quantity: single.quantity * 2 });
    for (const [name, fact] of Object.entries(facts))
      close(twice[asNutrient(name)!]?.amount, 2 * fact.amount);
    if (food[3] != null) assert.ok((facts['Šećeri']?.amount ?? 0) <= food[3] + 1e-8, food[0]);
    if (food[4] != null) assert.ok((facts['Zasićene masti']?.amount ?? 0) <= food[4] + 1e-8, food[0]);
  }
  assert.ok(known >= 413);
});
test('additional measures allow a personal target without fabricated defaults', () => {
  const inputs = { age: null, morningKg: null, heightCm: null, macros: EMPTY_GOALS };
  for (const n of ['Kofein', 'So', 'Vlakna', 'Šećeri', 'EPA'] as const) {
    assert.equal(dailyGoal(n, inputs).value, null);
    assert.equal(dailyGoal(n, { ...inputs, overrides: { [n]: 32 } }).value, 32);
  }
});

test('pack sizes, flavours and formulation revisions are searchable without reusing old labels', () => {
  for (const [query, id] of [
    ['THE glutamin 1kg', 'the-glutamine-1000-v1'],
    ['бс колаген', 'bs-collagen-v1'],
    ['magnezijum bisglicinat 120', 'bs-mg-120-v1'],
    ['NOW NAC 600', 'now-nac-600-v1'],
    ['now b50', 'now-b50-tablets-v1'],
    ['5stars chocolate 86', '5stars-isolate-chocolate-v1'],
    ['D3 K2 4000', 'ov-d3-k2-110-v1'],
    ['tribulus 360', 'ov-tribulus-360-v1'],
    ['keep sleep 300', 'ov-melatonin-300-v1'],
    ['cink 150', 'ov-zinc-150-v1'],
    ['ašvaganda 200', 'ov-ashwagandha-200-v1'],
    ['omega3 180 kapsula', 'ov-omega-180-v1'],
    ['kreatin lubenica', 'ov-watermelon-300-3g-v1'],
    ['orange 2600', 'ov-orange-500-3g-v1'],
    ['narandža 3400', 'ov-orange-500-4g-v1'],
    ['electrolyte tabs 90', 'ov-electro-v1'],
    ['OstroVit vitamin C 1000 120', 'ov-c-v1'],
  ])
    assert.equal(findProducts(query)[0]?.id, id, query);
  assert.equal(findProducts('OstroVit Electrolytes 90').length, 1);
  assert.equal(findProducts('OstroVit Vitamin C 1000 120').length, 1);
  close(doseValues(reminder('ov-orange-500-3g-v1'), 3).Kreatin, 2.288);
  close(doseValues(reminder('ov-orange-500-4g-v1'), 4).Kreatin, 3);
  close(doseValues(reminder('ov-watermelon-300-3g-v1'), 1.5)['Kreatin monohidrat'], 1.3);
});

test('mixed powders, capsules and tablets keep their units and do not count components twice', () => {
  const quantities: Record<string, number> = {
    'the-glutamine-1000-v1': 7.5,
    'bs-collagen-v1': 5.5,
    'bs-mg-120-v1': 1,
    'now-b50-tablets-v1': 1,
    'now-nac-600-v1': 1,
    'ov-d3-k2-110-v1': 1,
    'ov-omega-180-v1': 1,
    '5stars-isolate-chocolate-v1': 30,
  };
  const doses = Object.entries(quantities).flatMap(
    ([id, q]) => recordDose([], [], reminder(id), date, q).doses,
  );
  const totals = microDiary([], date, date, doses);
  close(totals('L-glutamin').amount!, 7.5);
  close(totals('Hidrolizat kolagena').amount!, 5000);
  close(totals('Vitamin C').amount!, 60.5);
  close(totals('Vitamin B6').amount!, 50.55);
  close(totals('Vitamin B9').amount!, 680);
  close(totals('Folna kiselina').amount!, 400);
  close(totals('Magnezijum').amount!, 125);
  close(totals('Magnezijum bisglicinat').amount!, 625);
  close(totals('N-acetilcistein').amount!, 600);
  close(totals('Selen').amount!, 25);
  close(totals('Vitamin D').amount!, 100);
  close(totals('Vitamin K2').amount!, 100);
  close(totals('Riblje ulje').amount!, 1000);
  close(totals('EPA').amount!, 180);
  close(totals('DHA').amount!, 120);
  close(totals('Šećeri').amount!, 0);
  assert.equal(totals('Vlakna').amount, null);
  const macros = dailySummary([], date, doses);
  close(macros.energy.known, 122.7);
  close(macros.protein.known, 25.8);
});

test('one physical quantity scales the original label once even after editing the schedule', () => {
  const whey = reminder('5stars-isolate-chocolate-v1');
  const weight = productById(whey.productId)!.scoopGrams!;
  assert.equal(weight, 30);
  const r: Routine = {
    ...whey,
    quantity: 1,
    unit: 'Merica',
    labelUnit: 'g',
    gramsPerUnit: { Merica: weight },
  };
  assert.equal(matchProduct(whey.productId, r)?.id, whey.productId);
  const dose = recordDose([r], [], r, date, 0.5).doses[0];
  r.gramsPerUnit!.Merica = 28;
  close(doseValues(r).Proteini, 24.08);
  close(doseValues(dose).Proteini, 12.9);
  close(dailySummary([], date, [dose, dose]).energy.known, 61.35);
  const total = microDiary([], date, date, [dose])('Proteini');
  close(total.amount!, 12.9);
  assert.equal(total.items[0].fact?.url, productById(whey.productId)?.url);
  const edited = recordDose([r], [dose], dose, date, 1.5);
  close(doseValues(edited.doses[0]).Proteini, 38.7);
  assert.equal(edited.supplements[0].gramsPerUnit?.Merica, 28);
  assert.throws(() => doseValues({ ...r, gramsPerUnit: {} }));
  assert.equal(convertDose(1, 'Tableta', 'Kapsula', { Kapsula: 0.5 }), null);
  assert.equal(convertDose(2, 'Tableta', 'Kapsula', { Tableta: 0.5, Kapsula: 0.25 }), 4);
  assert.equal(convertDose(5, 'g', 'Merica', { Merica: 0 }), null);
  assert.equal(convertDose(0, 'g', 'g'), null);
  close(
    doseValues(
      { ...reminder('bs-mg-120-v1'), labelUnit: 'Kapsula', unit: 'g', gramsPerUnit: { Kapsula: 0.75 } },
      1.5,
    ).Magnezijum,
    250,
  );
});
test('one scoop need not equal one label portion and missing weights stay unknown', () => {
  for (const product of products) {
    if (product.scoopGrams === undefined) continue;
    assert.equal(product.unit, 'g');
    const weights = { Merica: product.scoopGrams };
    const amount = convertDose(product.basis, 'g', 'Merica', weights)!;
    close(convertDose(amount, 'Merica', 'g', weights)!, product.basis);
    const scaled = doseValues({ ...product, labelUnit: 'g', unit: 'Merica', gramsPerUnit: weights }, amount);
    for (const [key, value] of Object.entries(product.values)) close(scaled[asNutrient(key)!], value);
  }
  const collagen = productById('bs-collagen-v1')!;
  close(
    doseValues(
      { ...collagen, labelUnit: 'g', unit: 'Merica', gramsPerUnit: { Merica: collagen.scoopGrams } },
      2,
    )['Vitamin C'],
    60.5,
  );
});
test('secondary pins are opt-in, separate, deduplicated and capped after normalization', () => {
  const favorites = ['Natrijum', 'Kalijum', 'Magnezijum'];
  assert.deepEqual(favoriteGroups({ favorites }), [favorites, []]);
  assert.deepEqual(
    favoriteGroups({
      favorites,
      extraFavorites: ['Kalijum', 'Vitamin K', 'Vitamin K1', 'L-glutamin', '?', 'Kofein', 'So'],
    }),
    [favorites, ['Vitamin K1', 'L-glutamin', 'Kofein']],
  );
  assert.deepEqual(
    favoriteGroups({ favorites: [], extraFavorites: ['Vitamin K2', 'Vitamin B6', 'Vlakna'] }),
    [[], ['Vitamin K2', 'Vitamin B6', 'Vlakna']],
  );
});

test('new catalog sources scale per tablet, mass and volume without changing unspecified products', () => {
  const tabs = entry('OstroVit Electrolyte Tabs', '2');
  const minerals = intakeFacts(tabs);
  close(minerals.Magnezijum?.amount, 100);
  close(minerals.Kalijum?.amount, 200);
  close(minerals.Natrijum?.amount, (208 * 2) / 3);
  close(minerals.So?.amount, (208 * 2) / 3 / 400);
  assert.equal(minerals.Kalijum?.url, productById('ov-electro-v1')?.url);
  assert.deepEqual(intakeFacts({ ...tabs, unit: 'g' }), {});
  assert.deepEqual(intakeFacts({ ...tabs, item_kind: 'supplement' }), {});
  close(microDiary([tabs, tabs], date)('Kalijum').amount!, 200);
  const sprite = intakeFacts(entry('Sprite limun i limeta', '330'));
  close(sprite.Natrijum?.amount, 52);
  close(sprite.So?.amount, 0.13);
  close(sprite.Šećeri?.amount, 31);
  const oil = intakeFacts(entry('Ulje od semenki bundeve', '10'));
  close(oil['Vitamin E']?.amount, 0.52);
  assert.ok(oil['Vitamin E']?.estimated);
  for (const name of ['Heba gazirana voda', 'Voda'])
    assert.equal(intakeFacts(entry(name, '500')).Natrijum, undefined);
  const strong = entry('Heba Strong gazirana voda', '500');
  const water = intakeFacts(strong);
  close(water.Natrijum?.amount, 550);
  close(water.Magnezijum?.amount, 6.7);
  close(water.Hlorid?.amount, 30);
  close(water.Fluorid?.amount, 0.725);
  assert.ok(water.Natrijum?.estimated);
  assert.equal(dailySummary([strong], date).waterMl, 500);
  assert.equal(dailySummary([strong], date).fluidMl, 500);
});

test('regional vitamin estimates preserve the exact domestic declaration and its provenance', () => {
  const white = intakeFacts(entry('Monster Energy Ultra White (Zero Sugar)', '500'));
  close(white['Vitamin B5']?.amount, 21);
  close(white['Vitamin B12']?.amount, 12.5);
  assert.ok(white['Vitamin B12']?.estimated);
  assert.equal(white.So?.estimated, false);
  const throttle = intakeFacts(entry('Monster Energy Full Throttle Zero Sugar', '250'));
  close(throttle['Vitamin B6']?.amount, 2);
  assert.equal(throttle['Vitamin B6']?.estimated, false);
  close(throttle['Vitamin B2']?.amount, 1.75);
  assert.ok(throttle['Vitamin B2']?.estimated);
});
