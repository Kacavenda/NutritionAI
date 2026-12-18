import { test, expect, type Page } from '@playwright/test';
const button = (p: Page, name: string | RegExp) =>
  p
    .getByRole('button', { name, exact: typeof name === 'string' })
    .filter({ visible: true })
    .last();
const field = (p: Page, name: string) =>
  p.getByRole('textbox', { name, exact: true }).filter({ visible: true }).last();
const saved = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('nutritionai-web-personal-v1')!));
test.beforeEach(async ({ page: p }) => {
  await p.route('https://**/*', (r) => r.abort());
  await p.clock.setFixedTime(new Date('2026-10-14T10:00:00Z'));
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto('/nutrition');
  await button(p, 'Otvori moj dnevnik').click();
  await expect(p.getByText('Još nema unosa za ovaj dan.')).toBeVisible();
  await p.evaluate(() => {
    const k = 'nutritionai-web-personal-v1',
      s = JSON.parse(localStorage.getItem(k)!);
    s.goals.energy = 2500;
    s.goals.fluids = 4000;
    s.ai.profile.age = 20;
    s.ai.profile.height_cm = 175;
    s.weights = [
      {
        id: 'w1',
        weight_kg: 93,
        measured_at: '2026-10-13T06:00:00Z',
        local_date: '2026-10-13',
        period: 'morning',
      },
      {
        id: 'w2',
        weight_kg: 99,
        measured_at: '2026-10-13T21:00:00Z',
        local_date: '2026-10-13',
        period: 'night',
      },
    ];
    localStorage.setItem(k, JSON.stringify(s));
  });
});
test('calculator, macros, schedule and one date only', async ({ page: p }, info) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('/nutrition');
  await button(p, 'Ciljevi').click();
  await button(p, 'Trening i odmor').click();
  for (const day of ['Pon', 'Sre', 'Pet', 'Sub']) await button(p, day).click();
  await button(p, 'Kalkulator').click();
  await expect(field(p, 'Kilaža')).toHaveValue('93');
  await expect(field(p, 'Visina')).toHaveValue('175');
  await expect(button(p, 'Podesi makroe')).toBeDisabled();
  await button(p, 'Muški').click();
  await button(p, 'Prosečna aktivnost').click();
  await button(p, 'Aktivan dan').click();
  await button(p, 'Mršavljenje').click();
  await p.screenshot({ path: info.outputPath('input.png') });
  await button(p, 'Podesi makroe').click();
  await expect(p.getByTestId('ratio-1')).toHaveText('53%');
  const slider = p.getByRole('slider', { name: 'Ugljeni hidrati' });
  for (let i = 0; i < 5; i++) await slider.press('ArrowRight');
  await expect(p.getByTestId('ratio-1')).toHaveText('58%');
  await expect(p.getByTestId('ratio-2')).toHaveText('23%');
  await expect(p.getByTestId('ratio-0')).toHaveText('19%');
  await p.screenshot({ path: info.outputPath('macros.png') });
  await button(p, 'Vrati predlog').click();
  await button(p, 'Prenesi u ciljeve').click();
  await expect(field(p, 'Kalorije · Trening')).toHaveValue('3268');
  await expect(field(p, 'Kalorije · Odmor')).toHaveValue('2897');
  await expect(field(p, 'Sve tečnosti (ml)')).toHaveValue('4000');
  await button(p, 'Sub').click();
  await expect(field(p, 'Kalorije · Trening')).toHaveValue('3321');
  await button(p, 'Sub').click();
  await p.screenshot({ path: info.outputPath('plan.png') });
  await field(p, 'Kalorije · Trening').fill('3200');
  await button(p, 'Uto').click();
  await expect(field(p, 'Kalorije · Trening')).toHaveValue('3200');
  expect((await saved(p)).goals.energy).toBe(2500);
  await button(p, 'Sačuvaj ciljeve').click();
  await expect(button(p, 'Promeni tip dana · Trening')).toBeVisible();
  await p.goto('/');
  await expect(p.getByTestId('calorie-ring')).toHaveAttribute('aria-label', '0 od 3.200 kilokalorija');
  await p.screenshot({ path: info.outputPath('home.png') });
  await button(p, 'Promeni tip dana · Trening').click();
  await button(p, 'Odmor').click();
  await p.screenshot({ path: info.outputPath('date.png') });
  await button(p, /Primeni samo za/).click();
  await expect(button(p, 'Promeni tip dana · Odmor')).toBeVisible();
  await p.goto('/nutrition');
  await button(p, 'Promeni tip dana · Odmor').click();
  await button(p, 'Automatski').click();
  await button(p, 'Vrati automatski izbor').click();
  await expect(button(p, 'Promeni tip dana · Trening')).toBeVisible();
  expect((await saved(p)).goalBook.overrides).toEqual({});
  await p.goto('/nutrition?date=2026-10-13');
  await expect(p.getByText(/2.500 kcal/).first()).toBeVisible();
  await expect(button(p, /Promeni tip dana/)).toHaveCount(0);
  expect((await saved(p)).entries).toEqual([]);
  expect(errors).toEqual([]);
});
test('details, validation and cancelling calculation do not write data', async ({ page: p }, info) => {
  await p.setViewportSize({ width: 345, height: 770 });
  await p.goto('/nutrition');
  await button(p, 'Detalji').click();
  await button(p, 'Kalkulator kalorija').click();
  await button(p, 'Ženski').click();
  await button(p, 'Prosečna aktivnost').click();
  await button(p, 'Blago aktivan dan').click();
  await field(p, 'Godine').fill('17');
  await expect(button(p, 'Podesi makroe')).toBeDisabled();
  await field(p, 'Godine').fill('32');
  await field(p, 'Kilaža').fill('80,5');
  await button(p, 'Gojenje').click();
  await p.screenshot({ path: info.outputPath('narrow.png') });
  await button(p, 'Podesi makroe').click();
  await button(p, 'Prenesi u ciljeve').click();
  await expect(field(p, 'Kalorije (kcal)')).not.toHaveValue('2500');
  await button(p, 'Odustani').click();
  const state = await saved(p);
  expect(state.goals.energy).toBe(2500);
  expect(state.ai.profile.age).toBe(20);
  expect(state.goalBook).toBeUndefined();
});

test('training and rest fields rebalance on the phone keyboard and survive reopening', async ({
  page: p,
}, info) => {
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.setViewportSize({ width: 440, height: 880 });
  await p.goto('/goals');
  await field(p, 'Kalorije (kcal)').fill('3125');
  await field(p, 'Proteini (g)').fill('171.9');
  await field(p, 'Ugljeni hidrati (g)').fill('414.1');
  await field(p, 'Masti (g)').fill('86.8');
  await button(p, 'Trening i odmor').click();
  await expect(field(p, 'Kalorije · Trening')).toHaveValue('3503');
  for (const label of ['Pon', 'Sre', 'Čet', 'Sub']) await button(p, label).click();
  await expect(field(p, 'Kalorije · Trening')).toHaveValue('3287');
  await expect(field(p, 'Kalorije · Odmor')).toHaveValue('2909');
  const rest = field(p, 'Kalorije · Odmor');
  await rest.fill('');
  await rest.pressSequentially('2850');
  await expect(field(p, 'Kalorije · Trening')).toHaveValue('3331.25');
  const pairs = [
    ['Proteini', '183.2', '156.8'],
    ['Ugljeni hidrati', '441.4', '377.6'],
    ['Masti', '92.5', '79.2'],
  ];
  for (const [key, trainValue, restValue] of pairs) {
    await expect(field(p, key + ' · Trening')).toHaveValue(trainValue);
    await expect(field(p, key + ' · Odmor')).toHaveValue(restValue);
  }
  await expect(p.getByText('3.125 kcal', { exact: true })).toBeVisible();
  await rest.blur();
  await p.screenshot({ path: info.outputPath('linked.png') });
  await button(p, 'Sačuvaj ciljeve').click();
  await expect(button(p, 'Promeni tip dana · Trening')).toBeVisible();
  await p.goto('/goals');
  await expect(rest).toHaveValue('2850');
  await expect(field(p, 'Kalorije · Trening')).toHaveValue('3331.25');
  await field(p, 'Kalorije · Trening').fill('3250');
  await expect(rest).toHaveValue('2958.33');
  await expect(field(p, 'Proteini · Odmor')).toHaveValue('162.7');
  await expect(field(p, 'Masti · Trening')).toHaveValue('90.3');
  await expect(field(p, 'Sve tečnosti (ml)')).toHaveValue('4000');
  await button(p, 'Odustani').click();
  expect((await saved(p)).goals.energy).toBe(3125);
  expect((await saved(p)).goalBook.versions.at(-1).rest.energy).toBe(2850);
});
