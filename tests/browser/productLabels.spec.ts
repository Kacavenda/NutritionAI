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

test('two tablets from a three-tablet label, only confirmed doses affect mineral totals', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 });
  for (const name of ['Suplementi', 'Dodaj suplement']) await button(p, name).click();
  await field(p, 'Naziv ili proizvođač').fill('електролити');
  await button(p, 'OstroVit Electrolytes · 90 tableta').click();
  await expect(field(p, 'Dnevna doza')).toHaveValue('');
  await expect(field(p, 'Vrednosti na pakovanju za')).toHaveValue('3');
  await expect(field(p, 'Kalijum (mg)')).toHaveValue('300');
  await field(p, 'Dnevna doza').fill('2');
  await button(p, 'Sačuvaj raspored').click();
  await expect(button(p, 'Kalijum')).toHaveCount(0);
  await button(p, 'Označi kao uzeto OstroVit Electrolytes · 90 tableta u 09:00').click();
  await button(p, 'Potvrdi dozu').click();
  await expect(button(p, 'Kalijum')).toContainText('200 mg');
  await p.reload();
  await expect(button(p, 'Magnezijum')).toContainText('100 mg');
  await button(p, 'Magnezijum').click();
  await button(p, 'Pregled svih izvora').click();
  await expect(p.getByText(/2 tablete · Deklaracija/)).toBeVisible();
});
test('food label: coffee drink, caffeine and sugars share the existing list and sources', async ({
  page: p,
}) => {
  await p.emulateMedia({ colorScheme: 'dark' });
  const { foods } = await import('../../src/catalog/foods');
  await p.goto('/entry?food=' + foods.findIndex((f) => f[0].includes('kafa i keks 300')));
  await field(p, 'Količina u mililitrima').fill('300');
  await button(p, 'Sačuvaj napitak').click();
  await button(p, 'Vitamini i minerali').click();
  await field(p, 'Pretraga').fill('kofein');
  await expect(button(p, 'Kofein')).toContainText('90 mg');
  await button(p, 'Kofein').click();
  await expect(button(p, 'Napici')).toContainText('90 mg');
  await button(p, 'Izmeni cilj').click();
  await field(p, 'Količina za jedan dan (mg)').fill('180');
  await button(p, 'Sačuvaj cilj').click();
  await expect(p.getByText('50% cilja')).toBeVisible();
});
test('pre-workout, undo and decimal quantities on a narrow iPhone', async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 812 });
  await p.goto('/products');
  await field(p, 'Naziv ili proizvođač').fill('preworkout');
  const product = 'Applied Nutrition ABE Candy Ice Blast · 375 g (UK, 12,5 g)';
  await button(p, product).click();
  await expect(field(p, 'Kofein (mg)')).toHaveValue('200');
  await field(p, 'Dnevna doza').fill('6,25');
  await button(p, 'Sačuvaj raspored').click();
  await button(p, 'Označi kao uzeto ' + product + ' u 09:00').click();
  await button(p, 'Potvrdi dozu').click();
  await expect(button(p, 'Kofein')).toContainText('100 mg');
  await expect(button(p, 'Energija')).toContainText('0,9 kcal');
  await button(p, 'Uzeta doza ' + product + ' u 09:00').click();
  await button(p, 'Poništi unos').click();
  await expect(button(p, 'Kofein')).toHaveCount(0);
});
test('Collagen Pro logs vitamin C and B6 in proportion to the actual powder weight', async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 812 });
  await p.goto('/products');
  await field(p, 'Naziv ili proizvođač').fill('kolagen pro');
  const product = 'Basic Supplements Collagen Pro · 400 g';
  await button(p, product).click();
  await expect(field(p, 'Vrednosti na pakovanju za')).toHaveValue('11');
  await expect(field(p, 'Hidrolizat kolagena (mg)')).toHaveValue('10000');
  await expect(field(p, 'Dnevna doza')).toHaveValue('');
  await field(p, 'Dnevna doza').fill('5,5');
  await button(p, 'Sačuvaj raspored').click();
  await expect(button(p, 'Vitamin B6')).toHaveCount(0);
  await button(p, 'Označi kao uzeto ' + product + ' u 09:00').click();
  await button(p, 'Potvrdi dozu').click();
  await expect(button(p, 'Vitamin C')).toContainText('60,5 mg');
  await p.reload();
  await expect(button(p, 'Vitamin B6')).toContainText('0,55 mg');
  await button(p, 'Vitamin C').click();
  await button(p, 'Pregled svih izvora').click();
  await expect(p.getByText(/5,5 g · Deklaracija/)).toBeVisible();
});
