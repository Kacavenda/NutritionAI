import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyGoal, dailyProgress, type GoalInputs } from '../src/domain/microGoals';
import { nutrientList } from '../src/domain/nutrientNames';
import { EMPTY_GOALS } from '../src/domain/journal';

const profile: GoalInputs = {
  age: 22,
  heightCm: 180,
  morningKg: 88.4,
  macros: { fluids: null, energy: 2500, protein: 130, carbs: 270, fat: 100 },
};
const empty: GoalInputs = { age: null, heightCm: null, morningKg: null, macros: EMPTY_GOALS };

test('all 29 keys can be overridden, 28 have sourced references without any profile data', () => {
  assert.equal(nutrientList.length, 29);
  for (const name of nutrientList) {
    const def = dailyGoal(name, empty);
    assert.ok(def.url.startsWith('https://'));
    if (name === 'Vitamin K2') assert.equal(def.value, null);
    else assert.ok(def.value && def.value > 0 && Number.isFinite(def.value));
    const changed = dailyGoal(name, { ...profile, overrides: { [name]: 13 } });
    assert.equal(changed.value, 13);
    assert.equal(changed.personal, true);
    assert.equal(changed.base, dailyGoal(name, profile).value);
  }
  assert.equal(dailyGoal('Fluorid', empty).label, 'Bezbednosna vrednost');
});
test('calcium age bands and potassium override are independent of calories', () => {
  assert.equal(dailyGoal('Kalcijum', profile).value, 1000);
  assert.equal(dailyGoal('Kalcijum', { ...profile, age: 25 }).value, 950);
  assert.equal(dailyGoal('Kalcijum', empty).value, 800);
  const own = { ...profile, overrides: { Kalijum: 4000 } };
  assert.equal(dailyGoal('Kalijum', profile).value, 3500);
  assert.equal(dailyGoal('Kalijum', own).value, 4000);
  assert.equal(dailyGoal('Kalijum', { ...own, overrides: { Kalijum: undefined } }).value, 3500);
  assert.equal(dailyGoal('Magnezijum', own).value, 375);
});
test('B1 and B3 use planned energy once, falling back to complete macros and then label values', () => {
  for (const name of ['Vitamin B1', 'Vitamin B3'] as const) {
    const target = dailyGoal(name, profile);
    const fallback = dailyGoal(name, { ...profile, macros: { ...profile.macros, energy: null } });
    assert.equal(target.value, name === 'Vitamin B1' ? 1.05 : 16.74);
    assert.equal(target.value, fallback.value);
    assert.equal(dailyGoal(name, { ...profile, macros: { ...profile.macros, fat: 0 } }).value, target.value);
    assert.equal(
      dailyGoal(name, { ...profile, macros: { ...profile.macros, energy: null, fat: null } }).value,
      dailyGoal(name, empty).value,
    );
  }
});
test('K1 uses weight then reference height then adult AI without borrowing it for K2', () => {
  assert.equal(dailyGoal('Vitamin K1', profile).value, 88.4);
  assert.equal(dailyGoal('Vitamin K1', { ...profile, morningKg: null }).value, 71.3);
  assert.equal(dailyGoal('Vitamin K1', empty).value, 70);
  assert.equal(dailyGoal('Vitamin K2', profile).value, null);
});
test('bounded progress distinguishes unknown, no logs, measured zero, small amounts and excess', () => {
  assert.equal(dailyProgress(null, 100, 2), null);
  assert.equal(dailyProgress(null, 100, 0)?.text, '0%');
  assert.equal(dailyProgress(0, 100)?.text, '0%');
  assert.equal(dailyProgress(1, 1000)?.text, '<1%');
  assert.equal(dailyProgress(99.9, 100)?.text, '99%');
  assert.equal(dailyProgress(292.3, 1000)?.text, '29%');
  assert.equal(dailyProgress(14, null), null);
  assert.equal(dailyProgress(14, 0), null);
  assert.deepEqual(dailyProgress(4010, 4000), { fraction: 1, text: '100%', above: true });
});
