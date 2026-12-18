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

const whey = '5 Stars 100% Whey Isolate čokolada · 2 kg';
const read = (p: Page) =>
  p.evaluate(() => JSON.parse(localStorage.getItem('nutritionai-training-v1-personal')!));
test('whey scoop converts grams and protein, keeps the label and freezes the confirmed weight', async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.goto('/products');
  await field(p, 'Naziv ili proizvođač').fill('5stars');
  await button(p, whey).click();
  const qty = field(p, 'Dnevna doza');
  await expect(qty).toHaveValue('');
  await button(p, 'Merica').click();
  const grams = field(p, 'Težina jedne merice');
  await expect(grams).toHaveValue('30');
  await qty.fill('1');
  await expect(p.getByText('30 g · 25,8 g proteina')).toBeVisible();
  await p.screenshot({ path: info.outputPath('whey.png') });
  await button(p, 'g').click();
  await expect(qty).toHaveValue('30');
  await qty.fill('15');
  await button(p, 'Merica').click();
  await expect(qty).toHaveValue('0,5');
  await expect(p.getByText('15 g · 12,9 g proteina')).toBeVisible();
  await grams.fill('28');
  await expect(p.getByText('14 g · 12,04 g proteina')).toBeVisible();
  await expect(field(p, 'Vrednosti na pakovanju za')).toHaveValue('100');
  await expect(field(p, 'Proteini (g)')).toHaveValue('86');
  await button(p, 'Sačuvaj raspored').click();
  const mark = button(p, 'Označi kao uzeto ' + whey + ' u 09:00');
  await expect(mark).toContainText('0,5 merice');
  await p.reload();
  await mark.click();
  await field(p, 'Uzeta količina').fill('1,5');
  await expect(p.getByText('Prema deklaraciji · 42 g')).toBeVisible();
  await button(p, 'Potvrdi dozu').click();
  await expect(button(p, 'Proteini')).toContainText('36,12 g');
  await button(p, 'Moj raspored').click();
  await button(p, 'Izmeni ' + whey + ' u 09:00').click();
  await expect(grams).toHaveValue('28');
  await grams.fill('30');
  await button(p, 'Sačuvaj izmene').click();
  await expect(button(p, 'Proteini')).toContainText('36,12 g');
  const snapshot = await read(p);
  expect(snapshot.supplements[0].gramsPerUnit.Merica).toBe(30);
  expect(snapshot.doses[0]).toMatchObject({
    labelUnit: 'g',
    unit: 'Merica',
    quantity: 1.5,
    gramsPerUnit: { Merica: 28 },
    productId: '5stars-isolate-chocolate-v1',
  });
  await p.goto('/nutrition');
  await expect(p.getByText(/171,8|172/).first()).toBeVisible();
});
test('capsules and tablets with a gram label require their own weight and allow decimals', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 812 });
  await p.goto('/dose?product=the-glutamine-1000-v1');
  for (const [unit, name] of [
    ['Kapsula', 'kapsule'],
    ['Tableta', 'tablete'],
  ]) {
    await button(p, unit).click();
    await field(p, 'Dnevna doza').fill('2');
    const weight = field(p, 'Težina jedne ' + name);
    await expect(weight).toHaveValue('');
    await weight.fill('0');
    await button(p, 'Sačuvaj raspored').click();
    await expect(p.getByText(/mora biti veća od nule/)).toBeVisible();
    await weight.fill(unit === 'Tableta' ? '0.75' : '0,5');
  }
  await expect(field(p, 'L-glutamin (g)')).toHaveValue('5');
  await button(p, 'Sačuvaj raspored').click();
  await button(p, 'Označi kao uzeto THE Nutrition THE Glutamine Neutral · 1000 g u 09:00').click();
  await button(p, 'Potvrdi dozu').click();
  await expect(button(p, 'L-glutamin')).toContainText('1,5 g');
});
test('two independent groups of three survive reload, allow all tracked ingredients and avoid repeats', async ({
  page: p,
}, info) => {
  test.setTimeout(45000);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.evaluate(() =>
    localStorage.setItem(
      'nutritionai-training-v1-personal',
      JSON.stringify({
        favorites: ['Kalijum', 'Natrijum', 'Magnezijum'],
        microGoals: { Vlakna: 30 },
        doses: [
          {
            id: 'x',
            name: 'Primer',
            date: '2026-10-14',
            time: '09:00',
            quantity: 1,
            unit: 'Tableta',
            basis: 1,
            values: {
              Kalijum: 2100,
              Natrijum: 1200,
              Magnezijum: 225,
              Kofein: 90,
              Vlakna: 18,
              'Vitamin K2': 45,
              'Vitamin B6': 1.4,
            },
          },
        ],
      }),
    ),
  );
  await p.goto('/micros');
  await button(p, 'Izmeni').click();
  await button(p, 'Dodatni izbor').click();
  const add = async (q: string, n = q) => {
    await field(p, 'Pretraga').fill(q);
    await button(p, n).click();
    await expect(field(p, 'Pretraga')).toHaveValue('');
  };
  await add('So');
  await add('Kofein');
  await add('Vlakna');
  await expect(button(p, 'Moj izbor')).toContainText('3 od 3');
  await expect(button(p, 'Dodatni izbor')).toContainText('3 od 3');
  await p.screenshot({ path: info.outputPath('pins.png') });
  await button(p, 'Vitamin K2').click();
  await expect(p.getByText(/Ukloni jednu stavku iz grupe/)).toBeVisible();
  await button(p, 'Sačuvaj izbor').click();
  await expect(button(p, 'Izmeni dodatni izbor')).toBeVisible();
  await p.reload();
  await expect(button(p, 'Vlakna')).toContainText('60%');
  await expect(button(p, 'So')).toContainText('3 g');
  await expect(button(p, 'Kofein')).toContainText('90 mg');
  await p.screenshot({ path: info.outputPath('daily.png') });
  await p.goto('/nutrition');
  await expect(button(p, 'Vitamini i minerali')).toContainText('Kofein 90 mg');
  await button(p, 'Vitamini i minerali').click();
  await button(p, 'Izmeni dodatni izbor').click();
  await button(p, 'So').click();
  await add('k2', 'Vitamin K2');
  await button(p, 'Kofein').click();
  await add('glutamin', 'L-glutamin');
  await button(p, 'Vlakna').click();
  await add('b6', 'Vitamin B6');
  await field(p, 'Pretraga').fill('Kalijum');
  await expect(p.getByText('Nema rezultata za tu pretragu.')).toBeVisible();
  await button(p, 'Sačuvaj izbor').click();
  await expect(button(p, 'L-glutamin')).toContainText('Nepoznato');
  await expect(button(p, 'Vitamin K2')).toContainText('45 µg');
  const state = await read(p);
  expect(state.favorites).toEqual(['Kalijum', 'Natrijum', 'Magnezijum']);
  expect(state.extraFavorites).toEqual(['Vitamin K2', 'L-glutamin', 'Vitamin B6']);
  await button(p, 'L-glutamin').click();
  await expect(button(p, 'Izmeni cilj')).toBeVisible();
});

test('narrow display preserves both groups and supports a tablet label measured in grams', async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 320, height: 690 });
  await p.emulateMedia({ colorScheme: 'light' });
  await p.goto('/dose?product=ov-electro-v1');
  await field(p, 'Dnevna doza').fill('2');
  await button(p, 'g').click();
  await field(p, 'Težina jedne tablete').fill('1,5');
  await expect(field(p, 'Dnevna doza')).toHaveValue('3');
  await expect(field(p, 'Vrednosti na pakovanju za')).toHaveValue('3');
  await button(p, 'Tableta').click();
  await expect(field(p, 'Dnevna doza')).toHaveValue('2');
  await button(p, 'g').click();
  await button(p, 'Sačuvaj raspored').click();
  await button(p, 'Označi kao uzeto OstroVit Electrolytes · 90 tableta u 09:00').click();
  await expect(p.getByText('Prema deklaraciji · 2 tablete')).toBeVisible();
  await button(p, 'Potvrdi dozu').click();
  await expect(button(p, 'Magnezijum')).toContainText('100 mg');
  await p.goto('/micros');
  await button(p, 'Izmeni').click();
  await button(p, 'Dodaj u grupu Dodatni izbor').click();
  await button(p, 'Mononezasićene masti').click();
  await button(p, 'Magnezijum bisglicinat').click();
  await button(p, 'Hidrolizat kolagena').click();
  await button(p, 'Sačuvaj izbor').click();
  await expect(button(p, 'Izmeni dodatni izbor')).toBeVisible();
  await expect(button(p, 'Mononezasićene masti')).toContainText('Nepoznato');
  await p.screenshot({ path: info.outputPath('narrow.png') });
  await button(p, 'Izmeni dodatni izbor').click();
  await expect(button(p, 'Dodatni izbor')).toContainText('3 od 3');
  await p.screenshot({ path: info.outputPath('narrowpins.png') });
  await button(p, 'Mononezasićene masti').click();
  await button(p, 'Magnezijum bisglicinat').click();
  await button(p, 'Hidrolizat kolagena').click();
  await button(p, 'Sačuvaj izbor').click();
  await expect(button(p, 'Izmeni')).toBeVisible();
  expect((await read(p)).extraFavorites).toEqual([]);
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
