import { expect, test, type Page } from '@playwright/test';
import { freshTraining, type Block } from '../../src/training/model';
import { importPlan } from '../../src/training/importPlan';
import { workbook } from '../blockFixture';

const button = (p: Page, name: string | RegExp) =>
  p
    .getByRole('button', { name, exact: typeof name === 'string' })
    .filter({ visible: true })
    .last();
const key = 'nutritionai-training-v1-personal';
const heading = ['EXERCISE', 'S', 'R', 'LOAD', 'RPE', 'S', 'R', 'LOAD', 'RPE'];
const set = (kg: string, reps: number, name = 'Competition Bench Press', count = 1) => [
  name,
  '3',
  String(reps),
  '250',
  '8',
  String(count),
  String(reps),
  kg,
  '7',
];
const block = (n: number): Block => ({
  id: 'block-' + n,
  source: { provider: 'Excel', link: '', blockId: 'block-' + n, name: 'Blok ' + n },
  readAt: 1,
  weeks: importPlan(
    workbook({
      name: 'Week 1',
      rows: [
        heading,
        set(['115', '122.5', '115', '117.5'][n - 1] ?? '', 4),
        set(n === 3 ? '130' : '', 1),
        set(n === 2 ? '140' : '', 2),
        set(n <= 7 ? '110' : '', 5, undefined, 2),
        set('100', 12, 'Paused Bench Press', 3),
      ],
    }),
  ),
});

for (const width of [320, 430]) {
  test('exact rep ranking, chart, drills and independent volume on ' + width, async ({ page: p }, info) => {
    await p.setViewportSize({ width, height: width === 320 ? 780 : 932 });
    await p.emulateMedia({ colorScheme: width === 320 ? 'light' : 'dark', reducedMotion: 'reduce' });
    await p.route('https://**/*', (r) => r.abort());
    const errors: string[] = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const training = freshTraining(false, '2026-10-14');
    training.blocks = Array.from({ length: 25 }, (_, i) => block(i + 1));
    await p.addInitScript(
      ({ key, training }) => {
        localStorage.setItem(
          'nutritionai-web-personal-v1',
          JSON.stringify({
            mode: 'personal',
            entries: [],
            operations: [],
            weights: [],
          }),
        );
        localStorage.setItem(key, JSON.stringify(training));
      },
      { key, training },
    );
    const shot = async (label: string) => {
      await p.evaluate(() => document.fonts.ready);
      await p.waitForFunction(() =>
        document
          .getAnimations()
          .every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
      );
      await p.screenshot({ path: info.outputPath(label + '.png') });
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    };
    const go = (label: string | RegExp) => button(p, label).click();
    await p.goto('/progress?exercise=Competition%20Bench%20Press');
    await go('Analiza vežbe');
    const rows = p.getByTestId('exercise-results').getByRole('button');
    const points = p.getByTestId('exercise-timeline').getByRole('button');
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toHaveAccessibleName('1. mesto · Blok 2 · 122,5 × 4 · RPE 7');
    await expect(rows.nth(1)).toHaveAccessibleName(/2. mesto · Blok 4/);
    await expect(rows.last()).toHaveAccessibleName(/3. mesto · Blok 3/);
    await expect(points.first()).toHaveAccessibleName(/Blok 1 · 115/);
    await shot('ranking');
    await rows.first().click();
    await expect(p.getByText('Najteža serija', { exact: true }).last()).toBeVisible();
    await shot('detail');
    await go('Nazad na poređenje');
    await go('1 ponavljanje');
    await expect(rows).toHaveCount(1);
    await expect(points).toHaveCount(1);
    await expect(rows.first()).toHaveAccessibleName(/Blok 3 · 130 × 1/);
    await shot('single');
    await points.first().click();
    await go('Nazad na poređenje');
    await go('5 ponavljanja');
    await expect(points).toHaveCount(7);
    await go('Sledeći blokovi');
    await expect(rows).toHaveCount(3);
    await go('1RM');
    await expect(p.getByTestId('exercise-best')).toHaveText('149,3');
    await shot('max');
    await go('Volumen');
    await expect(p.getByText('Blokovi sa unosom · 7 od 25')).toBeVisible();
    await go('Radne serije');
    await go('Izaberi blokove');
    await shot('picker');
    await go('Sa rezultatima · 7');
    await go('Primeni izbor');
    await expect(p.getByText('Blokovi sa unosom · 7 od 7')).toBeVisible();
    await go('Vežba · Competition Bench Press');
    await go('Sve vežbe');
    await go('Volumen (kg)');
    await shot('whole');
    await rows.first().click();
    await expect(p.getByText('Sve vežbe po nedeljama')).toBeVisible();
    await shot('weeks');
    await go('Nazad na poređenje');
    await go('Rekordi');
    await go('1 ponavljanje');
    await go('Izaberi blokove');
    await go('Poništi');
    await p.getByRole('checkbox', { name: 'Blok 1', exact: true }).click();
    await go('Primeni izbor');
    await expect(rows).toHaveCount(0);
    await expect(points).toHaveCount(0);
    await go('Prikaži blokove sa rezultatima');
    await expect(rows).toHaveCount(1);
    await go('Vežba · Competition Bench Press');
    await p.getByRole('textbox', { name: 'Pretraži vežbe' }).fill('pause');
    await go('Paused Bench Press');
    await expect(rows.first()).toHaveAccessibleName(/Blok 3 · 100 × 12/);
    await go('1RM');
    await expect(rows).toHaveCount(0);
    await p.goto('/block-compare');
    await go(/Vežba ·/);
    await go('Competition Bench Press');
    await go('3');
    await go('Analiza vežbe');
    await expect(p.getByText('Blokovi 22–25')).toBeVisible();
    await expect(p.getByText(/nema upisane serije za 3 ponavljanja/)).toBeVisible();
    await expect(rows).toHaveCount(0);
    await go('4 ponavljanja');
    await go('Prikaži blokove sa rezultatima');
    await expect(rows).toHaveCount(4);
    expect(errors).toEqual([]);
    expect(await p.evaluate((k) => JSON.parse(localStorage.getItem(k)!).blocks, key)).toEqual(
      training.blocks,
    );
  });
}
