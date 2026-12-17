import { test, expect, type Page } from '@playwright/test';
import { foods } from '../../src/catalog/foods';
import { freshTraining } from '../../src/training/model';
import { importPlan } from '../../src/training/importPlan';
import { clientTemplate } from '../blockFixture';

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

test('both food and liquid contribute to the day once and show separate sources', async ({ page: p }) => {
  await p.goto('/entry?food=' + foods.findIndex((f) => f[0] === 'Pileće belo meso bez kože'));
  await field(p, 'Količina u gramima').fill('150');
  await expect(p.getByText('501 mg', { exact: true })).toBeVisible();
  await button(p, 'Sačuvaj unos').click();
  await expect(p).toHaveURL(/nutrition/);
  await p.goto('/entry?food=' + foods.findIndex((f) => f[0] === 'Aqua Viva negazirana voda'));
  await field(p, 'Količina u mililitrima').fill('500');
  await expect(p.getByText('9,5 mg', { exact: true })).toBeVisible();
  await button(p, 'Sačuvaj napitak').click();
  await expect(button(p, 'Vitamini i minerali')).toContainText('Magnezijum 51,5 mg');
  await p.reload();
  await button(p, 'Vitamini i minerali').click();
  await button(p, 'Magnezijum').click();
  await expect(p.getByText('51,5', { exact: true })).toBeVisible();
  await expect(p.getByText('42 mg', { exact: true })).toBeVisible();
  await expect(p.getByText('9,5 mg', { exact: true })).toBeVisible();
  await button(p, 'Nazad').click();
  await field(p, 'Pretraga').fill('k2');
  await expect(button(p, 'Vitamin K2')).toContainText('12,6 µg');
  await button(p, 'Vitamin K2').click();
  await expect(p.getByText(/samo oblik MK-4/)).toBeVisible();
});
test('supplement schedule is local, editable, reversible and does not log nutrients', async ({ page: p }) => {
  await button(p, 'Suplementi').click();
  await button(p, 'Magnezijum bisglicinat').click();
  await field(p, 'Vreme (HH:MM)').fill('1830');
  await button(p, 'Dodaj suplement').click();
  const name = 'Magnezijum bisglicinat u 18:30';
  await button(p, 'Označi kao uzeto ' + name).click();
  await p.reload();
  await expect(button(p, 'Poništi oznaku za ' + name)).toBeVisible();
  await button(p, 'Poništi oznaku za ' + name).click();
  await button(p, 'Izmeni ' + name).click();
  await field(p, 'Vreme (HH:MM)').fill('930');
  await button(p, 'Sačuvaj izmene').click();
  await button(p, 'Izmeni Magnezijum bisglicinat u 09:30').click();
  await button(p, 'Ukloni suplement').click();
  await button(p, 'Ukloni iz rasporeda').click();
  await expect(p.getByText('Danas', { exact: true })).toHaveCount(0);
  await p.goto('/micros');
  await expect(button(p, 'Magnezijum')).toContainText('Nepoznato');
});
for (const colorScheme of ['light', 'dark'] as const)
  test('write badge stays on one line · ' + colorScheme, async ({ page: p }) => {
    await p.emulateMedia({ colorScheme });
    const t = freshTraining(false, '2026-10-14');
    const source = {
      name: 'Blok 1',
      provider: 'Google Sheets' as const,
      link: 'https://docs.google.com/spreadsheets/d/examplefileid123456789/edit',
      blockId: 'test',
    };
    t.source = source;
    t.blocks = [
      {
        id: 'test',
        source,
        weeks: importPlan(clientTemplate()),
        live: true,
        readAt: Date.parse('2026-10-14T10:00:00Z'),
      },
    ];
    await p.evaluate((t) => localStorage.setItem('nutritionai-training-v1-personal', JSON.stringify(t)), t);
    await p.goto('/training');
    for (const width of [320, 390, 440]) {
      await p.setViewportSize({ width, height: 850 });
      const label = button(p, 'Blok 1').getByText('Upis', { exact: true });
      await expect(label).toBeVisible();
      const sizes = await label.evaluate((el) => ({
        rect: el.getBoundingClientRect(),
        width: el.clientWidth,
        scroll: el.scrollWidth,
      }));
      expect(sizes.rect.height).toBeLessThan(24);
      expect(sizes.scroll).toBeLessThanOrEqual(sizes.width + 1);
      expect(sizes.rect.right).toBeLessThan(width - 20);
    }
  });
