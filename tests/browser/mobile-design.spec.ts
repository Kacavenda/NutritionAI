import { test, expect, type Page } from '@playwright/test';
import { freshTraining, moveFor } from '../../src/training/model';
import { foods, findFoods } from '../../src/catalog/foods';
import { demoSnapshot, DEMO_GOALS } from '../../src/domain/demo';
import { shiftDay } from '../../src/domain/summary';
import { buildEntry, draftFor } from '../../src/domain/journal';
import { samplePlan } from '../blockFixture';
import { randomUUID } from 'node:crypto';

const day = '2026-10-14',
  now = new Date(day + 'T10:00:00Z');
const chicken = findFoods('belo meso')[0],
  title = foods[chicken][0];
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const field = (p: Page, name: string) => p.getByRole('textbox', { name, exact: true });
test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', (route) => route.abort());
  await page.clock.setFixedTime(now);
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
test('food lookup, quantity confirmation and weight history on a small phone', async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 812 });
  await p.goto('/nutrition');
  await button(p, 'Otvori moj dnevnik').click();
  await button(p, 'Dodaj hranu').click();
  await field(p, 'Naziv').fill('Belo meso');
  await button(p, title).click();
  await button(p, 'Izaberi količinu').click();
  await field(p, 'Količina u gramima').fill('200');
  await field(p, 'Obrok (opciono)').fill('Ručak');
  await button(p, 'Sačuvaj unos').click();
  const total = p.getByTestId('journal-total').filter({ visible: true });
  await expect(total).toHaveText('202,0 kcal');
  await button(p, 'Ručak').click();
  await button(p, 'Izmeni ' + title).click();
  await button(p, 'Izmeni količinu').click();
  await field(p, 'Nova količina').fill('250');
  await button(p, 'Potvrdi promenu').click();
  await expect(p).toHaveURL(/\/meal\?/);
  await button(p, 'Nazad').click();
  await expect(p).toHaveURL(/\/nutrition(?:\?|$)/);
  await expect(total).toHaveText('252,5 kcal');
  await p.reload();
  await expect(total).toHaveText('252,5 kcal');
  await p.goto('/weight');
  await button(p, 'Dodaj merenje').click();
  await field(p, 'Težina u kilogramima').fill('82,5');
  await expect(field(p, 'Težina u kilogramima')).toHaveValue('82.5');
  await button(p, 'Jutro').click();
  await button(p, 'Sačuvaj merenje').click();
  await expect(p).toHaveURL(/\/weight(?:\?|$)/);
  await expect(p.getByTestId('morning-latest')).toHaveText('82,5 kg');
  await p.reload();
  await expect(p.getByTestId('morning-latest')).toHaveText('82,5 kg');
});
test('plan, exercise, resume, finish, progress and demo isolation', async ({ page: p }) => {
  await p.goto('/nutrition');
  await button(p, 'Otvori moj dnevnik').click();
  await p.goto('/');
  await button(p, 'Trening danas').click();
  await expect(p.getByRole('tab', { name: 'Trening', selected: true })).toBeVisible();
  await button(p, 'Dodaj vežbe').click();
  await button(p, 'High bar čučanj').click();
  await button(p, 'Sačuvaj izbor (1)').click();
  await button(p, 'Započni trening').click();
  await button(p, 'Pauziraj trening').click();
  await button(p, 'Nastavi trening').click();
  await field(p, 'Težina u kg').fill('87,5');
  await button(p, 'Potvrdi seriju').click();
  await expect(p.getByText('1 od 3', { exact: true })).toBeVisible();
  await p.reload();
  await expect(p.getByText('1 od 3', { exact: true })).toBeVisible();
  await button(p, 'Pregled i završetak').click();
  await field(p, 'Komentar za trening').fill('Lagana serija');
  await button(p, 'Završi trening').click();
  await button(p, 'High bar čučanj').click();
  await expect(p.getByText('Lagana serija')).toBeVisible();
  await button(p, 'Prikaži napredak').click();
  await expect(p.getByText('87.5', { exact: true }).filter({ visible: true })).toBeVisible();
  await p.goto('/settings');
  await button(p, 'Demo prikaz').click();
  await p.goto('/log');
  await expect(p.getByText('Čučanj i benč').first()).toBeVisible();
  await expect(p.getByText('High bar čučanj', { exact: true })).toHaveCount(0);
  await p.goto('/settings');
  await button(p, 'Moji podaci').click();
  await p.goto('/log');
  await expect(button(p, 'High bar čučanj')).toHaveCount(1);
});

test('legacy training links preserve dates and allow returning to progress', async ({ page }) => {
  await page.goto('/weight?view=training&date=2026-10-12');
  await expect(page).toHaveURL(/\/training\?date=2026-10-12/);
  await expect(page.getByRole('tab', { name: 'Trening', selected: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Napredak' }).click();
  await expect(page.getByTestId('morning-latest')).toBeVisible();
  await page.getByRole('button', { name: 'Treninzi', exact: true, pressed: false }).click();
  await expect(page.getByRole('tab', { name: 'Trening', selected: true })).toBeVisible();
  await page.getByRole('button', { name: 'Kilaža', exact: true, pressed: false }).click();
  await expect(page.getByRole('tab', { name: 'Napredak', selected: true })).toBeVisible();
});

test('read the spreadsheet only after tapping import and select only after confirmation', async ({
  page: p,
}) => {
  const requests: string[] = [];
  await p.route('https://docs.google.com/**', (r) => {
    requests.push(r.request().method() + ' ' + r.request().url());
    return r.fulfill({
      body: Buffer.from(samplePlan()),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  });
  await p.goto('/nutrition');
  await button(p, 'Otvori moj dnevnik').click();
  await p.goto('/settings');
  await button(p, 'Blokovi treninga').click();
  await button(p, 'Dodaj blok').click();
  await field(p, 'Naziv bloka').fill('Probni plan');
  await field(p, 'Link tabele').fill('https://docs.google.com/spreadsheets/d/primer/edit');
  expect(requests).toEqual([]);
  await button(p, 'Učitaj preko linka').click();
  await expect(button(p, 'Sačuvaj i otvori plan')).toBeVisible();
  const source = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem('nutritionai-training-v1-personal') ?? '{}').source);
  expect(await source()).toBeUndefined();
  await button(p, 'Sačuvaj i otvori plan').click();
  await expect(button(p, 'Probni plan')).toBeVisible();
  await p.reload();
  expect((await source()).name).toBe('Probni plan');
  await expect(button(p, 'Probni plan')).toBeVisible();
  expect(requests).toEqual([
    expect.stringMatching(
      /^GET https:\/\/docs\.google\.com\/spreadsheets\/d\/primer\/export\?format=xlsx&_=\d+$/,
    ),
  ]);
  expect((await source()).link).toBe('https://docs.google.com/spreadsheets/d/primer/edit');
});
function fixtures() {
  const training = freshTraining(true, day);
  training.source!.link = 'https://docs.google.com/spreadsheets/d/primer/edit';
  const moves = training.plan[2].map(moveFor);
  moves[0].sets = [
    { kg: 120, reps: 5, rpe: 8 },
    { kg: 122.5, reps: 5, rpe: 8 },
  ];
  training.active = {
    ...training.history[0],
    id: randomUUID(),
    started: now.getTime() - 1520000,
    day,
    moves,
    breakUntil: now.getTime() + 83000,
  };
  const row = buildEntry(
    {
      ...draftFor(undefined, day),
      title,
      quantity: '200',
      meal: 'Ručak',
      energy: '101',
      protein: '23',
      fat: '1',
      carbs: '0',
      basis: '100',
    },
    randomUUID(),
    now,
  );
  const entries = [
    row,
    buildEntry(
      {
        ...draftFor(undefined, day),
        title: 'Beli pirinač (pre kuvanja)',
        quantity: '100',
        meal: 'Ručak',
        energy: '353',
        protein: '7',
        fat: '1',
        carbs: '79',
        basis: '100',
      },
      randomUUID(),
      now,
    ),
    buildEntry(
      { ...draftFor(undefined, day, 'beverage'), source: 'water', title: 'Voda', quantity: '500' },
      randomUUID(),
      now,
    ),
    buildEntry(
      {
        ...draftFor(undefined, day, 'beverage'),
        source: 'label',
        title: 'Mleko',
        quantity: '250',
        energy: '120',
        protein: '8',
        fat: '4',
        carbs: '13',
      },
      randomUUID(),
      now,
    ),
    ...Array.from({ length: 7 }, (_, i) =>
      buildEntry(
        {
          ...draftFor(undefined, shiftDay(day, -i)),
          title: 'Ovsene pahuljice',
          meal: 'Doručak',
          quantity: '100',
          energy: String(350 + i * 20),
          protein: '14',
          fat: '7',
          carbs: '59',
        },
        randomUUID(),
        now,
      ),
    ),
  ];
  return {
    training,
    diary: {
      entries,
      mode: 'personal',
      operations: [],
      goals: DEMO_GOALS,
      weights: demoSnapshot(day).weights,
    },
    id: row.id,
  };
}

for (const theme of ['light', 'dark'] as const)
  test('all approved views · ' + theme, async ({ page }) => {
    test.setTimeout(180000);
    const synthetic = fixtures();
    const paths: Record<string, string> = {
      home: '/',
      plan: '/training',
      details: '/details?food=' + chicken,
      entry: '/entry?food=' + chicken,
      confirm: '/confirm?id=' + synthetic.id,
      meal: '/meal?meal=Ru%C4%8Dak',
      empty: '/empty?date=2026-10-03',
    };
    const ids = [
      'plan',
      'file',
      'mapping',
      'day',
      'session',
      'exercises',
      'log',
      'finish',
      'sync',
      'progress',
      'recovery',
      'analysis',
      'calc',
      'home',
      'nutrition',
      'search',
      'details',
      'entry',
      'manual',
      'meal',
      'beverage',
      'hydration',
      'macros',
      'micros',
      'nutrient',
      'stats',
      'weight',
      'measure',
      'ai',
      'ai-modal',
      'confirm',
      'profile',
      'goals',
      'settings',
      'ai-settings',
      'notifications',
      'empty',
      'loading',
      'offline',
      'readonly',
      'conflict',
    ];
    expect(ids).toHaveLength(41);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.addInitScript(({ training, diary }) => {
      localStorage.setItem('nutritionai-web-personal-v1', JSON.stringify(diary));
      localStorage.setItem('nutritionai-training-v1-personal', JSON.stringify(training));
    }, synthetic);
    for (const id of ids)
      await test.step(id, async () => {
        await page.goto(paths[id] ?? '/' + id);
        await expect(page.getByRole('heading').first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        if (id === 'plan') await expect(button(page, 'Vežbe po danu')).toBeVisible();
        if (id === 'session') await expect(button(page, 'Potvrdi seriju')).toBeVisible();
        if (id === 'profile') await field(page, 'Sport i prioritet').fill('Trening snage');
        if (id === 'recovery') await button(page, 'Odmornost 7').click();
        if (id === 'confirm') await field(page, 'Nova količina').fill('250');
        if (id === 'entry') await field(page, 'Količina u gramima').fill('200');
        await page.evaluate(() => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        });
        await expect(page.locator('body')).not.toContainText(
          /NaN|Unmatched Route|undefined|Something went wrong/,
        );
        await page.screenshot({
          path: 'docs/screenshots/mobile-design/' + id + '-' + theme + '.png',
          animations: 'disabled',
        });
        await page.setViewportSize({ width: 320, height: 640 });
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        );
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(320);
        await page.setViewportSize({ width: 440, height: 956 });
        expect(errors).toEqual([]);
      });
  });
