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

const journal = (p: Page) =>
  p.evaluate(() => JSON.parse(localStorage.getItem('nutritionai-web-personal-v1')!).entries);
test('actual dose, correction, removal and a personal goal with sources', async ({ page: p }) => {
  await p.emulateMedia({ colorScheme: 'dark' });
  for (const name of ['Suplementi', 'Dodaj suplement', 'Magnezijum bisglicinat'])
    await button(p, name).click();
  await field(p, 'Dnevna doza').fill('2');
  await field(p, 'Vrednosti na pakovanju za').fill('2');
  await button(p, 'Dodaj nutrijent').click();
  await button(p, 'Magnezijum').click();
  await field(p, 'Magnezijum (mg)').fill('200');
  await button(p, 'Sačuvaj raspored').click();
  await button(p, 'Označi kao uzeto Magnezijum bisglicinat u 09:00').click();
  await field(p, 'Uzeta količina').fill('1');
  await button(p, 'Potvrdi dozu').click();
  await expect(button(p, 'Magnezijum')).toContainText('100 mg');
  await button(p, 'Magnezijum').click();
  await button(p, 'Izmeni cilj').click();
  await field(p, 'Količina za jedan dan (mg)').fill('400');
  await button(p, 'Sačuvaj cilj').click();
  await expect(p.getByText('25% cilja')).toBeVisible();
  await button(p, 'Pregled svih izvora').click();
  await expect(p.getByText(/1 kapsula · Uneta deklaracija/)).toBeVisible();
  await p.goto('/supplements');
  await button(p, 'Uzeta doza Magnezijum bisglicinat u 09:00').click();
  await button(p, 'Izmeni dozu').click();
  await field(p, 'Uzeta količina').fill('1,5');
  await button(p, 'Potvrdi dozu').click();
  await expect(button(p, 'Magnezijum')).toContainText('150 mg');
  await button(p, 'Moj raspored').click();
  await button(p, 'Izmeni Magnezijum bisglicinat u 09:00').click();
  await button(p, 'Ukloni suplement').click();
  await button(p, 'Ukloni iz rasporeda').click();
  await expect(button(p, 'Magnezijum')).toContainText('150 mg');
  await button(p, 'Uzeta doza Magnezijum bisglicinat u 09:00').click();
  await button(p, 'Poništi unos').click();
  await p.goto('/micros');
  await expect(button(p, 'Magnezijum')).toContainText('0%');
  await button(p, 'Izmeni').click();
  await button(p, 'Kalijum').click();
  await field(p, 'Pretraga').fill('Vitamin C');
  await button(p, 'Vitamin C').click();
  await button(p, 'Sačuvaj izbor').click();
  await p.goto('/nutrition');
  await expect(button(p, 'Vitamini i minerali')).toContainText('Vitamin C');
});
test('favorites survive reload and go directly to portion input', async ({ page: p }) => {
  await button(p, 'Dodaj hranu').click();
  await button(p, 'Dodaj u omiljene · Banana').click();
  await p.reload();
  await button(p, 'Omiljeno').click();
  await button(p, 'Banana').click();
  await expect(field(p, 'Količina u gramima')).toBeVisible();
  await button(p, 'Odustani').click();
  await button(p, 'Ukloni iz omiljenih · Banana').click();
  await expect(button(p, 'Banana')).toHaveCount(0);
});
test('save and use a two-portion recipe, copy a subset and guard a duplicate', async ({ page: p }) => {
  test.setTimeout(45000);
  await button(p, 'Dodaj hranu').click();
  await button(p, 'Recepti').click();
  await button(p, 'Novi recept').click();
  await field(p, 'Naziv recepta').fill('Kaša za dvoje');
  await field(p, 'Broj porcija').fill('2');
  for (const [name, quantity] of [
    ['Ovsene pahuljice', '120'],
    ['Banana', '200'],
    ['Moja Kravica sveže mleko 2,8%', '400'],
  ]) {
    await button(p, 'Dodaj sastojak').click();
    await field(p, 'Pronađi sastojak').fill(name);
    await button(p, name).click();
    await field(p, 'Količina sastojka').fill(quantity);
    await button(p, 'Dodaj u recept').click();
  }
  await button(p, 'Sačuvaj recept').click();
  await expect(button(p, 'Kaša za dvoje')).toContainText('419 kcal');
  expect(await journal(p)).toHaveLength(0);
  await p.reload();
  await button(p, 'Recepti').click();
  await button(p, 'Kaša za dvoje').click();
  await field(p, 'Obrok').fill('Doručak');
  await button(p, 'Prethodni dan').click();
  await button(p, 'Dodaj u dnevnik').click();
  await expect(button(p, 'Doručak')).toContainText('419 kcal');
  const rows = await journal(p);
  expect(rows.map((r: { quantity: number }) => r.quantity)).toEqual([60, 100, 200]);
  expect(rows[2].fluid_ml).toBe(200);
  await button(p, 'Doručak').click();
  await button(p, 'Kopiraj obrok').click();
  await button(p, 'Izostavi Banana').click();
  await button(p, 'Kopiraj obrok').click();
  await expect(button(p, 'Doručak')).toContainText('323 kcal');
  const result = await journal(p);
  expect(result).toHaveLength(5);
  expect(result.slice(0, 3)).toEqual(rows);
  expect(result[4].local_date).toBe('2026-10-14');
  await button(p, 'Doručak').click();
  await button(p, 'Kopiraj obrok').click();
  await button(p, 'Kopiraj obrok').click();
  await button(p, 'Odustani').click();
  expect(await journal(p)).toHaveLength(5);
  await button(p, 'Nazad').click();
  await button(p, 'Sačuvaj kao recept').click();
  await field(p, 'Naziv recepta').fill('Bez banane');
  await button(p, 'Sačuvaj recept').click();
  await expect(button(p, 'Sačuvaj kao recept')).toBeVisible();
  await p.goto('/search?tab=recipes');
  await expect(button(p, 'Bez banane')).toContainText('323 kcal');
  expect(await journal(p)).toHaveLength(5);
});
for (const colorScheme of ['light', 'dark'] as const)
  test('nutrition views at narrow phone widths · ' + colorScheme, async ({ page: p }, info) => {
    test.setTimeout(65000);
    await p.emulateMedia({ colorScheme });
    await p.evaluate(() => {
      const key = 'nutritionai-training-v1-personal';
      const data = JSON.parse(localStorage.getItem(key) ?? '{}');
      const item = {
        id: 'demo-item',
        time: '09:00',
        name: 'Magnezijum bisglicinat',
        unit: 'Kapsula',
        quantity: 2,
        basis: 2,
        values: { Magnezijum: 200 },
      };
      const doses = ['08', '09', '10', '11', '12', '13', '14'].map((d, i) => ({
        ...item,
        date: '2026-10-' + d,
        quantity: [1, 1.5, 1, 2, 1, 2, 1][i],
      }));
      const supplements = [
        { ...item, notify: false, takenOn: '2026-10-14' },
        {
          ...item,
          id: 'demo2',
          name: 'Elektroliti',
          notify: true,
          time: '15:30',
          unit: 'Tableta',
          values: {},
        },
      ];
      localStorage.setItem(
        key,
        JSON.stringify({
          ...data,
          supplements,
          doses,
          microGoals: { Magnezijum: 300 },
          favoriteFoods: ['Banana'],
        }),
      );
    });
    const errors: string[] = [];
    p.on('pageerror', (e) => errors.push(e.message));
    for (const [id, path] of Object.entries({
      journal: 'nutrition',
      search: 'search',
      recipe: 'recipe',
      supp: 'supplements',
      dose: 'dose?id=demo-item',
      micro: 'micros',
      mag: 'nutrient?name=Magnezijum',
      sources: 'nutrient?name=Magnezijum&sources=1',
      products: 'products',
      schedule: 'schedule',
      copy: 'copy-meal',
    })) {
      await p.goto('/' + path);
      await expect(p.getByRole('heading').first()).toBeVisible();
      await p.evaluate(() => document.fonts.ready);
      await expect(p.locator('body')).not.toContainText(/NaN|Unmatched Route|undefined|Something went wrong/);
      for (const width of [390, 320]) {
        await p.setViewportSize({ width, height: width === 320 ? 680 : 844 });
        await p.evaluate(
          () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        );
        await expect
          .poll(() => p.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width);
        if (width === 390) await p.screenshot({ path: info.outputPath(id + '.png'), animations: 'disabled' });
      }
    }
    expect(errors).toEqual([]);
  });
