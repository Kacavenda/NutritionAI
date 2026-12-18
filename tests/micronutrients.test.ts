import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { foods, catalogDraft, byPiece, isDrink } from '../src/catalog/foods';
import { drinkLabels } from '../src/catalog/drinkNutrients';
import { buildEntry, draftFor } from '../src/domain/journal';
import { dailySummary } from '../src/domain/summary';
import { nutritionList, unitFor, microText, favoritesFor } from '../src/domain/nutrientNames';
import { microDiary, intakeFacts } from '../src/domain/micronutrients';
import { reminderTime, routineList, toggleTaken, reminderDetail } from '../src/domain/supplements';

const day = '2026-10-14';
function entry(title: string, qty: string) {
  const f = foods.find((f) => f[0] === title)!;
  return buildEntry(catalogDraft(f, draftFor(undefined, day), qty), randomUUID());
}
test('USDA per 100 g amounts scale by quantity, vitamin K forms and units stay distinct', () => {
  const chicken = entry('Pileće belo meso bez kože', '150');
  const v = intakeFacts(chicken);
  assert.equal(v.Kalijum?.amount, 501);
  assert.equal(v.Magnezijum?.amount, 42);
  assert.equal(v['Vitamin K1']?.amount, 0);
  assert.equal(v['Vitamin K2']?.amount, 12.6);
  assert.equal(microText('Vitamin K2', 12.6), '12,6 µg');
  assert.equal(unitFor('Selen'), 'µg');
  assert.deepEqual(favoritesFor(['Vitamin K', 'Vitamin K2']), ['Vitamin K1', 'Vitamin K2']);
  assert.equal(intakeFacts({ ...chicken, title: 'Бело месо' }).Kalijum?.amount, 501);
  assert.deepEqual(intakeFacts({ ...chicken, title: 'Belo meso i pirinač' }), {});
  assert.deepEqual(intakeFacts({ ...chicken, unit: 'portion' }), {});
  assert.equal(intakeFacts(entry('Celo jaje (M)', '2')).Kalcijum?.amount, (56 * 88) / 100);
});
test('drink minerals, salt equivalence and partial sums count each journal identity once', () => {
  const chicken = entry('Pileće belo meso bez kože', '150');
  const water = entry('Aqua Viva negazirana voda', '500');
  const unknown = entry('Voda', '250');
  const items = [
    chicken,
    water,
    unknown,
    water,
    { ...chicken, id: 'deleted', deleted_at: 'now' },
    { ...water, id: 'not-confirmed', confirmed_intake: 0 },
    { ...water, id: 'other', local_date: '2026-10-13' },
  ];
  const sum = microDiary(items, day);
  assert.equal(sum('Magnezijum').amount, 51.5);
  assert.equal(sum('Magnezijum').count, 3);
  assert.equal(sum('Magnezijum').available, 2);
  assert.equal(sum('Vitamin K1').amount, 0);
  assert.equal(sum('Vitamin K2').available, 1);
  assert.equal(sum('Vitamin K2').estimated, true);
  assert.equal(sum('Hrom').amount, null);
  assert.equal(microDiary([unknown], day)('Kalijum').amount, null);
  assert.equal(dailySummary(items, day).fluidMl, 750);
  assert.equal(intakeFacts(entry('Powerade Mountain Blast', '500')).Natrijum?.amount, 264);
  assert.equal(
    intakeFacts(entry('Aqua Viva Sport Refresh pomorandža i marakuja', '500')).Natrijum?.amount,
    230,
  );
  assert.equal(intakeFacts(entry('Mg Mivela gazirana voda', '500')).Magnezijum?.amount, 171.5);
  assert.equal(intakeFacts(entry('Monster Energy Original', '500'))['Vitamin B12']?.amount, 12.5);
});
test('verified label totals win for their nutrient, survive changes and never add to the estimate', () => {
  const row = entry('Banana', '100');
  row.ai_metadata = {
    action_id: 'a',
    original_text: 'Primer',
    source_type: 'verified_saved_label',
    is_estimated: false,
    source_id: 'a',
    source_url: null,
    confidence: 1,
    preparation: 'raw',
    potassium_mg: 200,
    sodium_mg: 0,
    magnesium_mg: null,
  };
  const updated = buildEntry({ ...draftFor(row), quantity: '200' }, row.id, new Date(), row);
  const sum = microDiary([row, updated], day);
  assert.equal(sum('Kalijum').amount, 400);
  assert.equal(sum('Kalijum').estimated, false);
  assert.equal(sum('Natrijum').amount, 0);
  assert.equal(sum('Magnezijum').amount, 54);
  assert.equal(microDiary([updated, { ...updated, deleted_at: 'now' }], day)('Kalijum').amount, null);
  assert.equal(
    intakeFacts({ ...row, title: 'pirinač', ai_metadata: { ...row.ai_metadata, preparation: 'cooked' } })
      .Fosfor?.amount,
    43,
  );
  assert.equal(intakeFacts({ ...row, title: 'kuvani pirinač', ai_metadata: null }).Fosfor?.amount, 43);
  assert.equal(intakeFacts({ ...row, title: 'kuvani pirinač' }).Fosfor, undefined);
});
test('each nutrient has at least one documented source, no arbitrary zero or invalid number', () => {
  const seen = new Set<string>();
  let count = 0;
  for (const f of foods) {
    const a = intakeFacts({
      title: f[0],
      quantity: byPiece(f) ? 1 : 100,
      unit: isDrink(f) ? 'ml' : byPiece(f) ? 'portion' : 'g',
      item_kind: isDrink(f) ? 'beverage' : 'food',
    });
    if (Object.keys(a).length) count++;
    for (const [name, v] of Object.entries(a)) {
      seen.add(name);
      assert.ok(Number.isFinite(v.amount) && v.amount >= 0);
      assert.ok(v.url?.startsWith('https://'));
    }
  }
  assert.deepEqual([...seen].sort(), [...nutritionList].sort());
  assert.ok(count >= 397);
  for (const key of Object.keys(drinkLabels)) assert.ok(foods.some((f) => isDrink(f) && f[0] === key));
});
test('supplements use valid times, separate daily marks and keep repeated schedules distinct', () => {
  const item = { id: 'a', time: '900', name: 'Primer', notify: false };
  assert.equal(reminderTime('09:05'), '09:05');
  for (const s of ['24:00', '22:61', 'xx', '12', '6123']) assert.throws(() => reminderTime(s));
  const list = routineList([], item);
  assert.equal(list[0].time, '09:00');
  assert.throws(() => routineList(list, { ...item, id: 'b' }));
  const taken = toggleTaken(list, 'a', day);
  assert.match(reminderDetail(taken, day), /1 od 1/);
  assert.match(reminderDetail(taken, '2026-10-15'), /0 od 1/);
  assert.equal(toggleTaken(taken, 'a', day)[0].takenOn, undefined);
  assert.equal(routineList(taken, { ...item, id: 'b', time: '2100' }).length, 2);
});
