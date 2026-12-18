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
    s.goals = { energy: 2500, protein: 160, carbs: 300, fat: 70, fluids: 3000 };
    localStorage.setItem(k, JSON.stringify(s));
    const list = [
      {
        id: 'm',
        name: 'Magnezijum',
        time: '21:00',
        quantity: 1,
        basis: 1,
        unit: 'Kapsula',
        notify: false,
        values: { Magnezijum: 100 },
      },
      { id: 'c', name: 'Vitamin C', time: '08:00', unit: 'Tableta', quantity: 1, basis: 1, notify: false },
    ];
    localStorage.setItem(
      'nutritionai-training-v1-personal',
      JSON.stringify({
        supplements: list,
        routineHistory: [{ from: '2026-10-12', list }],
        recipes: [
          {
            id: 'rice',
            name: 'Pirinač sa uljem',
            portions: 4,
            cookedGrams: 900,
            ingredients: [
              {
                title: 'Beli pirinač (pre kuvanja)',
                unit: 'g',
                kind: 'food',
                basis: '100',
                quantity: '300',
                source: 'estimate',
                energy: '353',
                protein: '7',
                carbs: '79',
                fat: '1',
              },
              {
                title: 'Ulje',
                unit: 'g',
                kind: 'food',
                basis: '100',
                quantity: '20',
                source: 'estimate',
                energy: '900',
                protein: '0',
                carbs: '0',
                fat: '100',
              },
            ],
          },
        ],
      }),
    );
  });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.reload();
});
const click = async (p: Page, ...names: string[]) => {
  for (const n of names) await button(p, n).click({ timeout: 7500 });
};
test('rice, plan, log, finish day, review, undo', async ({ page: p }, info) => {
  await click(p, 'Dodaj hranu', 'Beli pirinač (pre kuvanja)', 'Pre i posle kuvanja');
  await field(p, 'Pre kuvanja').fill('300');
  await field(p, 'Posle kuvanja').fill('900');
  await field(p, 'Težina na tanjiru').fill('225');
  await expect(p.getByText('75', { exact: true }).last()).toBeVisible();
  await p.screenshot({ path: info.outputPath('cook.png') });
  await click(p, 'Dodaj u plan');
  await field(p, 'Naziv obroka').fill('Ručak');
  await click(p, 'Sačuvaj u plan');
  await expect(button(p, 'Potvrdi kao pojedeno')).toBeVisible();
  expect((await saved(p)).entries).toHaveLength(0);
  await p.reload();
  await expect(button(p, 'Potvrdi kao pojedeno')).toBeVisible();
  await p.screenshot({ path: info.outputPath('plan.png') });
  await click(p, 'Potvrdi kao pojedeno');
  await expect(button(p, 'Vrati u plan')).toBeVisible();
  expect((await saved(p)).entries[0].quantity).toBe(75);
  await click(p, 'Dnevnik', 'Završi dan', 'Potvrdi završetak', 'Nedeljni pregled');
  await expect(p.getByText(/Završen dan · ulazi/)).toBeVisible();
  await p.screenshot({ path: info.outputPath('weekly.png') });
  await click(p, 'Proteini', 'Otvori dnevnik', 'Ponovo otvori dan', 'Plan obroka', 'Vrati u plan');
  await expect(button(p, 'Potvrdi kao pojedeno')).toBeVisible();
  expect((await saved(p)).entries[0].deleted_at).toBeTruthy();
});
test('plan a recipe for tomorrow, edit and replace it', async ({ page: p }) => {
  await click(
    p,
    'Plan obroka',
    'Sutra',
    'Planiraj obrok',
    'Moji recepti',
    'Pirinač sa uljem',
    'Sačuvaj u plan',
  );
  await expect(button(p, 'Zameni obrok')).toBeVisible();
  expect((await saved(p)).plans[0].day).toBe('2026-10-15');
  await expect(button(p, 'Potvrdi kao pojedeno')).toHaveCount(0);
  await click(p, '1½');
  await expect.poll(async () => (await saved(p)).plans[0].quantity).toBe(1.5);
  await click(p, 'Zameni obrok', 'Namirnica ili napitak');
  await field(p, 'Pronađi sastojak').fill('Banana');
  await click(p, 'Banana', 'Nastavi', 'Sačuvaj izmene');
  await expect.poll(async () => (await saved(p)).plans[0].name).toBe('Banana');
  await click(p, 'Ukloni');
  await expect.poll(async () => (await saved(p)).plans).toHaveLength(0);
  expect((await saved(p)).entries).toHaveLength(0);
});
test('supplement skip, past corrections and future doses', async ({ page: p }, info) => {
  await click(p, 'Suplementi', 'Redovnost');
  await expect(button(p, 'Magnezijum · Kasnije · 21:00')).toBeVisible();
  await click(p, 'Vitamin C · Bez potvrde · 08:00', 'Preskoči dozu');
  await expect(button(p, 'Vitamin C · Preskočeno · 08:00')).toBeVisible();
  await button(p, /13\. oktobar/).click();
  await click(p, 'Magnezijum · Bez potvrde · 21:00', 'Potvrdi dozu');
  await expect(button(p, 'Magnezijum · Uzeto · 21:00')).toBeVisible();
  await p.screenshot({ path: info.outputPath('supp.png') });
  await click(p, '30 dana');
  await expect(p.getByText('20%', { exact: true }).first()).toBeVisible();
  await p.reload();
  await button(p, /13\. oktobar/).click();
  await click(p, 'Magnezijum · Uzeto · 21:00', 'Poništi unos');
  await expect(button(p, 'Magnezijum · Bez potvrde · 21:00')).toBeVisible();
});
test('measured recipe, diary copy and plan replacement keep the original intake', async ({ page: p }) => {
  await click(p, 'Dodaj hranu', 'Recepti', 'Pirinač sa uljem', 'Pre i posle kuvanja');
  await expect(field(p, 'Posle kuvanja')).toHaveValue('900');
  await field(p, 'Težina na tanjiru').fill('225');
  await field(p, 'Obrok').fill('Ručak');
  await click(
    p,
    'Dodaj u dnevnik',
    'Plan obroka',
    'Planiraj obrok',
    'Iz dnevnika',
    'Ručak',
    'Sutra',
    'Sačuvaj u plan',
  );
  await expect(button(p, 'Zameni obrok')).toBeVisible();
  await p.reload();
  await expect(button(p, 'Zameni obrok')).toBeVisible();
  const data = await saved(p);
  expect(data.entries.map((i: { quantity: number }) => i.quantity)).toEqual([75, 5]);
  expect(data.plans[0].day).toBe('2026-10-15');
  await click(
    p,
    'Dnevnik',
    'Dodaj hranu',
    'Beli pirinač (pre kuvanja)',
    'Pre i posle kuvanja',
    'Pileće belo meso',
  );
  await field(p, 'Pre kuvanja').fill('300');
  await field(p, 'Posle kuvanja').fill('200');
  await field(p, 'Težina na tanjiru').fill('100');
  await click(p, 'Dodaj u plan', 'Sutra');
  await button(p, /Ručak · 1 porc/).click();
  await click(p, 'Zameni obrok u planu');
  await expect.poll(async () => (await saved(p)).plans[0].unit).toBe('cooked');
  expect((await saved(p)).entries).toHaveLength(2);
});
test('an existing schedule starts tracking now without creating past misses', async ({ page: p }) => {
  await p.evaluate(() => {
    const k = 'nutritionai-training-v1-personal';
    const data = JSON.parse(localStorage.getItem(k)!);
    delete data.routineHistory;
    localStorage.setItem(k, JSON.stringify(data));
  });
  await p.goto('/adherence');
  await expect(button(p, 'Magnezijum · Kasnije · 21:00')).toBeVisible();
  await expect(p.getByText('0 od 1', { exact: true }).first()).toBeVisible();
  const history = await p.evaluate(
    () => JSON.parse(localStorage.getItem('nutritionai-training-v1-personal')!).routineHistory,
  );
  expect(history[0].from).toBe('2026-10-14');
  await button(p, /13\. oktobar/).click();
  await expect(p.getByText('Nema zabeleženih doza za ovaj dan.')).toBeVisible();
});

test('weekly preview shows the difference before closing a day and keeps it after reopening', async ({
  page: p,
}, info) => {
  await p.clock.setFixedTime(new Date('2026-12-18T19:13:00Z'));
  await p.evaluate(() => {
    const key = 'nutritionai-web-personal-v1';
    const state = JSON.parse(localStorage.getItem(key)!);
    state.goals.energy = 3500;
    state.entries = [
      {
        id: 'thursday',
        local_date: '2026-12-17',
        title: 'Obrok',
        confirmed_intake: 1,
        item_kind: 'food',
        quantity: 1,
        unit: 'portion',
        energy_kcal: 1862,
        protein_g: 150,
        carbs_g: 310,
        fat_g: 70,
      },
    ];
    localStorage.setItem(key, JSON.stringify(state));
  });
  await p.goto('/weekly?date=2026-12-17');
  const thursday = button(p, /Četvrtak, 17\. decembar/);
  await expect(thursday).toContainText('-1.638');
  await expect(p.getByText('-1.638', { exact: true }).last()).toBeVisible();
  await expect(p.getByText('0 od 7 dana', { exact: true })).toBeVisible();
  await expect(button(p, 'Završi dan')).toBeEnabled();
  await p.screenshot({ path: info.outputPath('openWeek.png') });
  await click(p, 'Proteini');
  await expect(thursday).toContainText('-10');
  await click(p, 'UH');
  await expect(thursday).toContainText('+10');
  await click(p, 'Masti');
  await expect(thursday).toContainText('0');
  await click(p, 'kcal', 'Završi dan', 'Potvrdi završetak');
  await expect(p.getByText(/Ukupno -1\.638 kcal/)).toBeVisible();
  await expect(p.getByText('1 od 7 dana', { exact: true })).toBeVisible();
  await p.reload();
  await expect(p.getByText(/Ukupno -1\.638 kcal/)).toBeVisible();
  await click(p, 'Ponovo otvori dan');
  await expect(p.getByText('0 od 7 dana', { exact: true })).toBeVisible();
  await expect(thursday).toContainText('-1.638');
  await button(p, /Petak, 18\. decembar/).click();
  await expect(button(p, 'Završi dan')).toHaveCount(0);
  await expect(p.getByText(/Nema unosa/).last()).toBeVisible();
  await thursday.click();
  await expect(button(p, 'Završi dan')).toBeEnabled();
  expect((await saved(p)).entries).toHaveLength(1);
});
