import { expect, test, type Page } from '@playwright/test';
import { samplePlan } from '../blockFixture';

const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
const field = (p: Page, name: string) =>
  p.getByRole('textbox', { name, exact: true }).filter({ visible: true }).last();
const item = (p: Page, n: number) => p.getByRole('checkbox', { name: 'Blok ' + n, exact: true }).last();
const link = (n: number) => 'https://docs.google.com/spreadsheets/d/demo' + n + '/edit';
const stored = (p: Page) =>
  p.evaluate(() => JSON.parse(localStorage.getItem('nutritionai-training-v1-personal') || '{}'));
test.beforeEach(async ({ page: p }) => {
  await p.route('https://**/*', (r) => r.abort());
  await p.route('https://docs.google.com/**', (r) =>
    r.fulfill({
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      body: Buffer.from(samplePlan()),
    }),
  );
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.goto('/nutrition');
  await button(p, 'Otvori moj dnevnik').click();
  await p.goto('/blocks');
  await button(p, 'Dodaj blokove').click();
});
test('25 sheets, create a folder, compare the selected blocks and remove membership', async ({
  page: p,
}, info) => {
  const snap = async (name: string) => {
    await p.waitForTimeout(400);
    await p.screenshot({ path: info.outputPath(name + '.png') });
  };
  await field(p, 'Linkovi Google tabela').fill(Array.from({ length: 25 }, (_, i) => link(i + 1)).join('\n'));
  await button(p, 'Proveri linkove').click();
  await expect(button(p, 'Dodaj 25 blokova')).toBeVisible();
  expect((await stored(p)).blocks ?? []).toHaveLength(0);
  await snap('add');
  await button(p, 'Dodaj 25 blokova').click();
  await button(p, 'Otvori blokove').click();
  await expect(button(p, 'Blok 25')).toContainText('Izabran');
  await button(p, 'Svi blokovi · 25').click();
  await expect(button(p, 'Blok 1')).toBeVisible();
  await button(p, 'Folderi').click();
  await button(p, 'Novi folder').click();
  await field(p, 'Naziv foldera').fill('Pre takmičenja');
  for (const n of [21, 22, 23, 24]) await item(p, n).click();
  await snap('edit');
  await button(p, 'Napravi folder').click();
  await expect(button(p, 'Poredi blokove iz foldera')).toBeVisible();
  await snap('folder');
  await button(p, 'Poredi blokove iz foldera').click();
  await expect(button(p, 'Izbor · 4')).toBeVisible();
  await p
    .getByRole('button', { name: /Vežba · / })
    .last()
    .click();
  await button(p, 'Čučanj').click();
  for (const n of [1, 2, 3, 4, 5]) await button(p, String(n)).click();
  await expect(p.getByText('95 × 5', { exact: true })).toHaveCount(4);
  await snap('compare');
  await button(p, 'Izbor · 4').click();
  await button(p, 'Izaberi sve').click();
  await button(p, 'Prikaži poređenje').click();
  await expect(p.getByText('95 × 5', { exact: true })).toHaveCount(25);
  await p.goto('/blocks');
  await expect(button(p, 'Pre takmičenja')).toBeVisible();
  await snap('home');
  await button(p, 'Novi folder').click();
  await expect(item(p, 23)).toBeDisabled();
  await p.goto('/blocks');
  await button(p, 'Pre takmičenja').click();
  await button(p, 'Dodaj ili ukloni blokove').click();
  await item(p, 23).click();
  await button(p, 'Sačuvaj izmene').click();
  await expect(button(p, 'Blok 23')).toHaveCount(0);
  await button(p, 'Dodaj ili ukloni blokove').click();
  await button(p, 'Ukloni folder').click();
  await button(p, 'Ukloni samo folder').click();
  await expect(button(p, 'Blok 25')).toContainText('Izabran');
  const data = await stored(p);
  expect(data.blockFolders).toHaveLength(0);
  expect(data.blocks).toHaveLength(25);
});
test('narrow phone, correction, repeated links and preserved selection', async ({ page: p }, info) => {
  await p.setViewportSize({ width: 320, height: 740 });
  await field(p, 'Linkovi Google tabela').fill(
    'Blok 24 ' + link(24) + '\nBlok 25 https://example.org/no\n' + link(24) + '#gid=2',
  );
  await button(p, 'Proveri linkove').click();
  await button(p, 'Blok 25 · Za proveru').click();
  await field(p, 'Link tabele').fill(link(25));
  await button(p, 'Ponovi proveru').click();
  await button(p, 'Dodaj 2 bloka').click();
  await button(p, 'Otvori blokove').click();
  await expect(button(p, 'Blok 25')).toContainText('Izabran');
  await button(p, 'Dodaj blokove').click();
  await field(p, 'Linkovi Google tabela').fill(link(24) + '\nBlok 26 ' + link(26));
  await button(p, 'Proveri linkove').click();
  await button(p, 'Dodaj 1 blok').click();
  await button(p, 'Otvori blokove').click();
  await expect(button(p, 'Blok 25')).toContainText('Izabran');
  await button(p, 'Poredi blokove').click();
  await expect(button(p, 'Izbor · 3')).toBeVisible();
  await p.waitForTimeout(350);
  await p.screenshot({ path: info.outputPath('narrow.png') });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
test('unavailable sheet stays on the device for a later correction, block details use chosen reps', async ({
  page: p,
}) => {
  await p.route('https://docs.google.com/**/private/**', (r) => r.fulfill({ status: 403, body: 'private' }));
  await field(p, 'Linkovi Google tabela').fill(
    'Blok 24 https://docs.google.com/spreadsheets/d/private/edit\nBlok 25 ' + link(25),
  );
  await button(p, 'Proveri linkove').click();
  await button(p, 'Dodaj 1 blok').click();
  await button(p, 'Otvori blokove').click();
  await expect(p).toHaveURL(/\/blocks$/);
  await expect(button(p, 'Tabele na čekanju · 1')).toBeVisible();
  await p.reload();
  await button(p, 'Tabele na čekanju · 1').click();
  await button(p, 'Blok 24 · Na čekanju').click();
  await field(p, 'Link tabele').fill(link(24));
  await button(p, 'Ponovi proveru').click();
  await button(p, 'Dodaj 1 blok').click();
  await button(p, 'Otvori blokove').click();
  await button(p, 'Blok 24').click();
  await button(p, '5').click();
  await expect(p.getByText('95 kg', { exact: true }).last()).toBeVisible();
  await button(p, 'Uporedi sa drugim blokovima').click();
  await expect(p.getByText('95 × 5', { exact: true })).toHaveCount(2);
  expect((await stored(p)).pendingSheets).toHaveLength(0);
});
