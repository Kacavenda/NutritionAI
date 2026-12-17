import { test, expect, type Page } from '@playwright/test';
import { freshTraining, moveFor, startWorkout } from '../../src/training/model';
import { DEMO_GOALS } from '../../src/domain/demo';
import { buildEntry, draftFor } from '../../src/domain/journal';
import { randomUUID } from 'node:crypto';

const today = '2026-10-14';
const now = new Date(today + 'T10:00:00Z');
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const field = (p: Page, name: string) => p.getByRole('textbox', { name, exact: true });
const trainingKey = 'nutritionai-training-v1-personal';
const fixture = () => {
  const data = freshTraining(true, today);
  const latest = data.history[0];
  latest.moves[0].sets = [
    { kg: 125, reps: 5, rpe: 8 },
    { kg: 135, reps: 2, rpe: 9 },
    { kg: 115, reps: 7, rpe: 7 },
  ];
  latest.moves.push(moveFor('Veslanje', 1));
  latest.active = 1;
  const older = data.history.at(-1)!;
  older.moves[0].sets[0].kg = 117.5;
  older.moves.push(moveFor('Veslanje', 1));
  older.active = 1;
  data.active = startWorkout('active', today, [moveFor('Veslanje', 0)], undefined, now.getTime());
  return data;
};
async function seed(page: Page, training = fixture()) {
  const entries = ['2026-10-11', today].map((date, i) =>
    buildEntry(
      {
        ...draftFor(undefined, date, 'beverage'),
        source: 'water',
        title: 'Voda',
        quantity: i ? '500' : '250',
      },
      randomUUID(),
      now,
    ),
  );
  const diary = { entries, mode: 'personal', operations: [], goals: DEMO_GOALS, weights: [] };
  await page.addInitScript(
    ({ trainingKey, training, diary }) => {
      if (!localStorage.getItem(trainingKey)) {
        localStorage.setItem('nutritionai-web-personal-v1', JSON.stringify(diary));
        localStorage.setItem(trainingKey, JSON.stringify(training));
      }
    },
    { trainingKey, training, diary },
  );
}
test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', (route) => route.abort());
  await page.clock.setFixedTime(now);
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
});

test('exercise progress keeps the chosen range and series through details, analysis and an unsent draft', async ({
  page: p,
}) => {
  await seed(p);
  await p.goto('/progress');
  const chart = button(p, 'Najveće opterećenje, 4 merenja');
  await expect(chart).toBeVisible();
  await button(p, '7 dana').click();
  await expect(chart).toHaveCount(0);
  await button(p, 'Prethodni period').click();
  await expect(p.getByText('1. oktobar – 7. oktobar')).toBeVisible();
  await button(p, 'Sledeći period').click();
  await expect(button(p, 'Sledeći period')).toHaveCount(0);
  await button(p, '90 dana').click();
  await button(p, 'Sva ponavljanja').click();
  await button(p, '5 pon.').click();
  await chart.click({ position: { x: 8, y: 55 } });
  await expect(p).toHaveURL(/finish\?.*sample2026-09-21/);
  await expect(p.getByText('Serija 1 · 5 ponavljanja')).toBeVisible();
  await expect(p.getByText('117,5', { exact: true })).toBeVisible();
  await button(p, 'Nazad na napredak').click();
  await expect(button(p, '90 dana')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(p, '5 pon.')).toBeVisible();
  await button(p, 'Pon.').click();
  await button(p, 'Sve težine').click();
  await button(p, '115 kg').click();
  await expect(button(p, 'Najviše ponavljanja, 4 merenja')).toBeVisible();
  await button(p, 'AI analiza').click();
  await expect(button(p, '90 dana')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(p, '115 kg')).toBeVisible();
  await button(p, 'Pitaj asistenta').click();
  await expect(field(p, 'Poruka AI asistentu')).toHaveValue(/High bar čučanj.*115 kg.*5 pon.*7 pon/);
  await expect(p).toHaveURL(/ai-modal\?training=1$/);
  await button(p, 'Zatvori AI razgovor').click();
  await button(p, 'Pogledaj rezultate').click();
  await expect(button(p, '115 kg')).toBeVisible();
  await button(p, 'Promeni vežbu').click();
  await field(p, 'Pretraži vežbe').fill('veslanj');
  await button(p, 'Veslanje').click();
  await expect(button(p, '115 kg')).toHaveCount(0);
  await expect(p.getByText('Nema rezultata za ovu vežbu.')).toBeVisible();
});
test('multiple sessions on the same day allow choosing the workout that contributed to volume', async ({
  page: p,
}) => {
  const data = fixture();
  const second = structuredClone(data.history[0]);
  second.id = 'second';
  second.name = 'Popodnevni trening';
  second.note = 'Druga sesija';
  second.started += 30000;
  data.history.unshift(second);
  await seed(p, data);
  await p.goto('/progress');
  await button(p, 'Obim').click();
  const chart = button(p, 'Ukupno podignuto, 4 merenja');
  const width = (await chart.boundingBox())!.width;
  await chart.click({ position: { x: width - 9, y: 50 } });
  await button(p, second.name).click();
  await expect(p.getByText(second.note)).toBeVisible();
  await expect(p.getByText(/Obim vežbe na ovom treningu/)).toBeVisible();
  await button(p, 'Nazad na napredak').click();
  await button(p, 'Čučanj i benč').click();
  await expect(p).toHaveURL(/finish\?.*sample2026-10-12/);
  await p.goto('/finish?id=does-not-exist');
  await expect(p.getByText('Trening nije pronađen')).toBeVisible();
});
test('edit a non-final set without adding one or restarting rest and keep notes after reload', async ({
  page: p,
}) => {
  const data = fixture();
  data.active!.moves[0].sets = [
    { kg: 80, reps: 5, rpe: null },
    { kg: 85, reps: 5, rpe: 7 },
  ];
  data.active!.breakUntil = now.getTime() + 30000;
  await seed(p, data);
  await p.goto('/session');
  await button(p, 'Izmeni seriju 1, 80 kg × 5').click();
  await field(p, 'Težina u kg').fill('82,5');
  await button(p, 'Sačuvaj izmenu').click();
  await button(p, 'Beleška').click();
  await field(p, 'Komentar za vežbu').fill('Uža pozicija');
  await p.reload();
  await expect(button(p, 'Izmeni seriju 1, 82,5 kg × 5')).toBeVisible();
  await expect(field(p, 'Komentar za vežbu')).toHaveValue('Uža pozicija');
  const active = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)!).active, trainingKey);
  expect(active.breakUntil).toBe(data.active!.breakUntil);
  expect(active.moves[0].sets).toHaveLength(2);
  expect(active.moves[0].sets[0].rpe).toBeNull();
});
test('prior week flows from plan to log and review, retaining separate drafts', async ({ page: p }) => {
  await seed(p);
  await p.goto('/training');
  await button(p, 'Prošla nedelja').click();
  await button(p, 'Dnevnik').click();
  await expect(p).toHaveURL(/log\?date=2026-10-07/);
  await button(p, 'Nedeljni pregled').click();
  await expect(p).toHaveURL(/recovery\?date=2026-10-05/);
  await field(p, 'Napomena').fill('Prva sedmica');
  await button(p, 'Odmornost 7').click();
  await button(p, 'Sledeća nedelja').click();
  await expect(field(p, 'Napomena')).toHaveValue('');
  await button(p, 'Ranije').click();
  await expect(field(p, 'Napomena')).toHaveValue('Prva sedmica');
  await button(p, 'Sačuvaj pregled').click();
  await expect(p).toHaveURL(/log\?date=2026-10-07/);
  const weeks = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)!).weeks, trainingKey);
  expect(weeks['2026-10-05'].scores[0]).toBe(7);
  expect(weeks['2026-10-12']).toBeUndefined();
  await button(p, 'Pogledaj statistiku').click();
  await expect(p).toHaveURL(/progress\?.*end=2026-10-11/);
  await expect(button(p, '7 dana')).toHaveAttribute('aria-pressed', 'true');
  await expect(
    p.getByText('5. oktobar – 11. oktobar', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
});
test('hydration returns to nutrition and opens the selected day of fluid history', async ({ page: p }) => {
  await seed(p);
  await p.goto('/nutrition');
  await button(p, 'Otvori tečnosti').click();
  await button(p, 'Nazad na ishranu').click();
  await expect(p).toHaveURL(/nutrition/);
  await button(p, 'Otvori tečnosti').click();
  await button(p, 'Istorija unosa').click();
  await button(p, 'Tečnosti, 2 merenja').click({ position: { x: 8, y: 50 } });
  await button(p, 'Otvori hidrataciju').click();
  await expect(p).toHaveURL(/hydration\?.*date=2026-10-11/);
  await expect(p.getByTestId('journal-total').filter({ visible: true })).toContainText('250');
  await button(p, 'Ručni unos').click();
  await expect(p).toHaveURL(/beverage\?.*date=2026-10-11/);
  await button(p, 'Odustani').click();
  await button(p, 'Nazad na ishranu').click();
  await expect(p).toHaveURL(/nutrition/);
});
test('older history can be expanded and session source is independent of the current plan', async ({
  page: p,
}) => {
  const data = fixture();
  for (let i = 0; i < 8; i++) {
    const older = structuredClone(data.history[0]);
    older.day = '2026-06-0' + (i + 1);
    older.id = 'old' + i;
    older.source = 'Prethodni plan';
    data.history.push(older);
  }
  await seed(p, data);
  await p.goto('/progress');
  await button(p, 'Sve').click();
  await button(p, 'Prikaži još').click();
  await button(p, '1. jun').click();
  await expect(p).toHaveURL(/finish\?.*id=old0/);
  await button(p, 'Prethodni plan').click();
  await expect(p.getByText('Prethodni plan', { exact: true }).filter({ visible: true })).toBeVisible();
  await button(p, 'Rezultati').click();
  await expect(p).toHaveURL(/finish\?.*id=old0/);
});
