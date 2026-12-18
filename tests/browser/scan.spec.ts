import { expect, test, type Page } from '@playwright/test';
const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
const input = (p: Page, name: string) =>
  p.getByRole('textbox', { name, exact: true }).filter({ visible: true }).last();
const code = '2000000012148';
const milk = 'Moja Kravica mleko 1,5%';
const chocolate = 'Magična čokoladica';
async function scan(p: Page) {
  await p.goto('/search');
  await button(p, 'Skeniraj').click();
  await button(p, 'Barkod').click();
  await input(p, 'Broj ispod barkoda').fill(code);
  await button(p, 'Pronađi proizvod').click();
}
test.beforeEach(async ({ page: p }) => {
  await p.route('https://**/*', (r) => r.abort());
  await p.setViewportSize({ width: 375, height: 812 });
  await p.goto('/nutrition');
  await button(p, 'Otvori moj dnevnik').click();
  await expect(button(p, 'Dodaj hranu')).toBeVisible();
});
test('pair an existing milk and scan again without duplicating the product or calories', async ({
  page: p,
}) => {
  await scan(p);
  await input(p, 'Naziv proizvoda').fill('млеко');
  await expect(button(p, milk)).toBeVisible();
  await button(p, milk).click();
  await expect(input(p, 'Energija')).toHaveValue('43');
  await expect(input(p, 'So')).toHaveValue('0.12');
  await input(p, 'Naziv proizvoda').fill('Moja Kravica čokoladno mleko posebno');
  await expect(input(p, 'Energija')).toHaveValue('');
  await input(p, 'Naziv proizvoda').fill('Moja kravica mleko 1.5%');
  await expect(input(p, 'Energija')).toHaveValue('43');
  await button(p, 'Poveži barkod').click();
  await expect(button(p, 'Dodaj u dnevnik')).toBeVisible();
  await scan(p);
  await input(p, 'Količina').fill('250');
  await expect(p.getByText('107,5 kcal', { exact: true }).last()).toBeVisible();
  await button(p, 'Dodaj u dnevnik').click();
  await expect(p.getByTestId('journal-total').filter({ visible: true })).toHaveText('107,5 kcal');
  await p.goto('/hydration');
  await expect(p.getByTestId('journal-total').filter({ visible: true })).toHaveText('250 ml');
  await p.goto('/search');
  await input(p, 'Naziv').fill(milk);
  await expect(p.getByRole('button', { name: milk, exact: true })).toHaveCount(1);
});
test('save a named bar by pasted label, search after reload and re-scan', async ({ page: p }) => {
  await scan(p);
  await button(p, 'Sačuvaj proizvod').click();
  await expect(p.getByText(/Upiši naziv proizvoda/).last()).toBeVisible();
  await input(p, 'Naziv proizvoda').fill(chocolate);
  await button(p, 'Nalepi tekst').click();
  await input(p, 'Tekst deklaracije').fill(
    '100 g\nEnergija 410 kcal\nProteini 10 g\nUgljeni hidrati 45 g\nMasti 20 g\nŠećeri 30 g\nSo 0,4 g',
  );
  await button(p, 'Popuni polja').click();
  await expect(input(p, 'So')).toHaveValue('0.4');
  await button(p, 'Sačuvaj proizvod').click();
  await button(p, 'Potvrdi i sačuvaj').click();
  await expect(button(p, 'Dodaj u dnevnik')).toBeVisible();
  await p.goto('/nutrition');
  await expect(p.getByText(chocolate, { exact: true })).toHaveCount(0);
  await p.goto('/search');
  await input(p, 'Naziv').fill('magicna');
  await button(p, chocolate).click();
  await button(p, 'Izaberi količinu').click();
  await input(p, 'Količina u gramima').fill('50');
  await expect(p.getByText('205', { exact: true }).last()).toBeVisible();
  await scan(p);
  await expect(p.getByText(chocolate, { exact: true }).last()).toBeVisible();
  await expect(input(p, 'Količina')).toHaveValue('100');
});
test('Open Food Facts is opt-in, results are editable and require confirmation', async ({ page: p }) => {
  let calls = 0;
  await p.route('https://world.openfoodfacts.org/**', async (r) => {
    calls++;
    expect(r.request().url()).toContain('/api/v3/product/' + code + '?fields=');
    expect(r.request().postData()).toBeNull();
    await r.fulfill({
      json: {
        status: 'success',
        product: {
          code,
          quantity: '0.5 l',
          product_name: 'Probno mleko',
          nutriments: { 'energy-kcal_100g': 50, sugars_100g: 4 },
        },
      },
    });
  });
  await scan(p);
  await expect(input(p, 'Naziv proizvoda')).toBeVisible();
  expect(calls).toBe(0);
  await button(p, 'Proveri javnu bazu').click();
  await expect(input(p, 'Naziv proizvoda')).toHaveValue('Probno mleko');
  await input(p, 'Naziv proizvoda').fill('Probno mleko novo');
  await expect(input(p, 'Energija')).toHaveValue('50');
  await expect(input(p, 'So')).toHaveValue('');
  await input(p, 'Energija').fill('55');
  await button(p, 'Sačuvaj proizvod').click();
  await button(p, 'Potvrdi i sačuvaj').click();
  await expect(p.getByText(/55 kcal na 100 ml/).last()).toBeVisible();
  expect(calls).toBe(1);
});
test('meal photo prototype does not save', async ({ page: p }) => {
  await p.setViewportSize({ width: 320, height: 700 });
  await p.goto('/search');
  await button(p, 'Skeniraj').click();
  await button(p, 'Fotografija obroka').click();
  await expect(p.getByText('422,6 kcal', { exact: true })).toBeVisible();
  await input(p, 'Količina · Ovsene pahuljice').fill('100');
  await expect(p.getByText('564,6 kcal', { exact: true })).toBeVisible();
  await button(p, 'Recepti').click();
  await button(p, 'Ovas sa mlekom').click();
  await button(p, 'Dodaj namirnicu').click();
  await input(p, 'Pronađi sastojak').fill('banana');
  await button(p, 'Banana').click();
  await button(p, 'Dodaj u recept').click();
  await button(p, 'Pregled obroka').click();
  await expect(p.getByText('Primer nije upisan u dnevnik.')).toBeVisible();
  await p.goto('/nutrition');
  await expect(p.getByText('Banana', { exact: true })).toHaveCount(0);
});
test('direct label photo can be enlarged, edited and saved by name without a code', async ({ page: p }) => {
  await p.goto('/search');
  await button(p, 'Skeniraj').click();
  await button(p, 'Deklaracija').click();
  const file = p.waitForEvent('filechooser');
  await button(p, 'Iz galerije').click();
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  await (await file).setFiles({ name: 'primer.png', mimeType: 'image/png', buffer: pixel });
  await button(p, 'Uvećaj sliku').click();
  await button(p, 'Zatvori').click();
  await input(p, 'Naziv proizvoda').fill('Moj čokoladni napitak');
  await button(p, '100 ml').click();
  await input(p, 'Energija').fill('62');
  await button(p, 'Sačuvaj proizvod').click();
  await button(p, 'Potvrdi i sačuvaj').click();
  await expect(button(p, 'Dodaj u dnevnik')).toBeVisible();
  await p.goto('/search?kind=beverage');
  await input(p, 'Naziv').fill('moj cokoladni');
  await button(p, 'Moj čokoladni napitak').click();
  await expect(p.getByText('Vrednosti za 100 ml', { exact: true }).last()).toBeVisible();
  expect(await p.evaluate(() => JSON.stringify(localStorage).includes('data:image/'))).toBe(false);
});
