import { test, expect, type Page } from '@playwright/test';
const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
const field = (p: Page, name: string) =>
  p.getByRole('textbox', { name, exact: true }).filter({ visible: true }).last();
test.beforeEach(async ({ page: p }) => {
  await p.route('https://**/*', (r) => r.abort());
  await p.clock.setFixedTime(new Date('2026-10-14T10:00:00Z'));
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto('/nutrition');
  await button(p, 'Otvori moj dnevnik').click();
});

test('calcium percentage, sources, automatic targets, override and restore across views', async ({
  page: p,
}, info) => {
  test.setTimeout(45000);
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => {
    const key = 'nutritionai-web-personal-v1';
    const state = JSON.parse(localStorage.getItem(key)!);
    state.ai.profile.age = 22;
    state.ai.profile.height_cm = 180;
    state.goals.energy = 2500;
    state.weights = [
      {
        id: 'm',
        measured_at: '2026-10-13T07:00:00Z',
        local_date: '2026-10-13',
        weight_kg: 85,
        period: 'morning',
      },
      {
        id: 'n',
        measured_at: '2026-10-14T20:00:00Z',
        local_date: '2026-10-14',
        weight_kg: 99,
        period: 'night',
      },
    ];
    localStorage.setItem(key, JSON.stringify(state));
    const dose = {
      name: 'Primer',
      id: 's1',
      date: '2026-10-14',
      time: '11:00',
      unit: 'Tableta',
      quantity: 1,
      basis: 1,
      values: { Kalcijum: 292.3, Kalijum: 1400, Magnezijum: 45 },
    };
    localStorage.setItem('nutritionai-training-v1-personal', JSON.stringify({ doses: [dose] }));
  });
  await p.goto('/micros');
  await expect(button(p, 'Kalijum')).toContainText('40%');
  await expect(button(p, 'Kalcijum')).toContainText('29%');
  await expect(button(p, 'Cink')).toContainText('Nepoznato');
  await expect(button(p, 'Cink')).not.toContainText('0%');
  await button(p, 'Kalcijum').click();
  await expect(p.getByText('29% cilja', { exact: true })).toBeVisible();
  await expect(
    p.getByText('Osnovni cilj · 1.000 mg', { exact: true }).filter({ visible: true }).last(),
  ).toBeVisible();
  const ratio = await p
    .getByTestId('micro-progress-fill')
    .evaluate((e) => e.getBoundingClientRect().width / e.parentElement!.getBoundingClientRect().width);
  expect(ratio).toBeCloseTo(0.2923, 2);
  await p.screenshot({ path: info.outputPath('calcium.png') });
  await button(p, 'Nazad').click();
  await button(p, 'Kalijum').click();
  await button(p, 'Izmeni cilj').click();
  await expect(field(p, 'Količina za jedan dan (mg)')).toHaveValue('3500');
  await field(p, 'Količina za jedan dan (mg)').fill('4000');
  await button(p, 'Sačuvaj cilj').click();
  await expect(p.getByText('35% cilja', { exact: true })).toBeVisible();
  await p.goto('/nutrition');
  await expect(button(p, 'Vitamini i minerali')).toContainText('35%');
  await button(p, 'Suplementi').click();
  await expect(button(p, 'Kalijum')).toContainText('35%');
  await p.goto('/micros');
  await expect(button(p, 'Kalijum')).toContainText('35%');
  await button(p, 'Podesi ciljeve').click();
  await expect(button(p, 'Vitamin K1')).toContainText('85 µg');
  await expect(button(p, 'Vitamin B1')).toContainText('1,05 mg');
  await expect(button(p, 'Kalijum')).toContainText('4.000 mg');
  await button(p, 'Kalijum').click();
  await button(p, 'Vrati osnovnu vrednost · 3.500 mg').click();
  await expect(button(p, 'Kalijum')).toContainText('3.500 mg');
  await p.goto('/micros');
  await expect(button(p, 'Kalijum')).toContainText('40%');
  await button(p, 'Kalcijum').click();
  await button(p, 'Izmeni cilj').click();
  await field(p, 'Količina za jedan dan (mg)').fill('200');
  await button(p, 'Sačuvaj cilj').click();
  await expect(p.getByText('100% cilja', { exact: true })).toBeVisible();
  await expect(p.getByText('92,3 mg iznad cilja.', { exact: true })).toBeVisible();
});
