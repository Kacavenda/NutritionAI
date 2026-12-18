import { expect, test, type Page } from '@playwright/test';
import { clientTemplate, samplePlan, dayWithHiddenRows } from '../blockFixture';
import { freshTraining, startWorkout, moveFor } from '../../src/training/model';
import { importPlan } from '../../src/training/importPlan';

const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
const input = (p: Page, name: string) =>
  p.getByRole('textbox', { name, exact: true }).filter({ visible: true }).last();
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
test.beforeEach(async ({ page: p }) => {
  await p.route('https://**/*', (r) => r.abort());
  await p.clock.setFixedTime(new Date('2026-10-14T10:00:00Z'));
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto('/nutrition');
  await button(p, 'Otvori moj dnevnik').click();
});
test('link, file, change block, offline session, multiple prescriptions and comparison draft', async ({
  page: p,
}) => {
  await p.route('https://docs.google.com/**', (r) =>
    r.fulfill({ contentType: mime, body: Buffer.from(samplePlan()) }),
  );
  await p.goto('/training');
  await button(p, 'Moj plan').click();
  await button(p, 'Dodaj blok').click();
  await input(p, 'Naziv bloka').fill('Blok 25');
  await input(p, 'Link tabele').fill('https://docs.google.com/spreadsheets/d/first/edit?gid=1');
  await button(p, 'Učitaj preko linka').click();
  await button(p, 'Sačuvaj i otvori plan').click();
  await button(p, 'Ponedeljak').click();
  await expect(button(p, 'Čučanj')).toContainText('100 kg');
  await button(p, 'Sledeća nedelja bloka').click();
  await expect(button(p, 'Čučanj')).toContainText('6–9');
  await button(p, 'Prethodna nedelja bloka').click();
  await button(p, 'Ponedeljak').click();
  await button(p, 'Započni trening danas').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('100');
  await button(p, 'Potvrdi seriju').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('87.5');
  await expect(input(p, 'Ponavljanja')).toHaveValue('6');
  await p.goto('/blocks');
  await button(p, 'Dodaj blok').click();
  await input(p, 'Naziv bloka').fill('Blok 24');
  const picker = p.waitForEvent('filechooser');
  await button(p, 'Izaberi .xlsx iz Datoteka').click();
  await (await picker).setFiles({ name: 'plan.xlsx', mimeType: mime, buffer: Buffer.from(samplePlan()) });
  await button(p, 'Sačuvaj blok').click();
  await expect(button(p, 'Blok 25')).toContainText('Izabran');
  await input(p, 'Pretraži blokove').fill('24');
  await button(p, 'Blok 24').click();
  await button(p, 'Izaberi blok').click();
  await expect(p).toHaveURL(/\/training(?:\?|$)/);
  await p.reload();
  await expect(button(p, 'Blok 24')).toBeVisible();
  await expect(button(p, 'Započni trening danas')).toBeVisible();
  await button(p, 'Nastavi prethodni trening').click();
  await expect(button(p, 'Blok 25')).toBeVisible();
  await expect(input(p, 'Težina u kg')).toHaveValue('87.5');
  await p.goto('/analysis');
  await button(p, 'Uporedi blokove sa AI').click();
  const draft = p.getByPlaceholder('Obrok, napitak ili pitanje…');
  await expect(draft).toHaveValue(/Blok 25[\s\S]*Blok 24/);
  expect(await draft.inputValue()).not.toContain('https');
});
for (const theme of ['dark', 'light'] as const)
  test('25 blocks, reload failure, no layout overflow ' + theme, async ({ page: p }) => {
    const t = freshTraining(false, '2026-10-14');
    t.blocks = Array.from({ length: 25 }, (_, i) => ({
      id: String(i + 1),
      readAt: Date.now(),
      weeks: importPlan(samplePlan()),
      source: {
        name: 'Blok ' + (i + 1),
        provider: 'Google Sheets',
        link: 'https://docs.google.com/spreadsheets/d/demo' + i + '/edit',
        blockId: String(i + 1),
      },
    }));
    t.source = t.blocks[24].source;
    await p.evaluate(
      (data) => localStorage.setItem('nutritionai-training-v1-personal', JSON.stringify(data)),
      t,
    );
    await p.emulateMedia({ colorScheme: theme });
    await p.goto('/blocks');
    await expect(button(p, 'Blok 25')).toBeVisible();
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: '.test-dist/blocks-' + theme + '.png' });
    await p.setViewportSize({ width: 320, height: 720 });
    await input(p, 'Pretraži blokove').fill('Блок 19');
    await expect(button(p, 'Blok 19')).toBeVisible();
    await expect(button(p, 'Blok 20')).toHaveCount(0);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await button(p, 'Učitaj ponovo').click();
    await expect(p.getByText(/Google Sheets nije odgovorio ni na drugi pokušaj/)).toBeVisible();
    await p.goto('/training');
    await expect(button(p, 'Blok 25')).toBeVisible();
    await expect(button(p, 'Benč')).toBeVisible();
  });
test('manual reload requires confirmation and keeps a single source, removal preserves the local plan', async ({
  page: p,
}) => {
  let title = 'Čučanj';
  let reads = 0;
  await p.route('https://docs.google.com/**', (r) => {
    reads++;
    return r.fulfill({ contentType: mime, body: Buffer.from(samplePlan(title)) });
  });
  const t = freshTraining(false, '2026-10-14');
  t.plan['2'] = ['Veslanje'];
  t.source = {
    name: 'Moj blok',
    provider: 'Google Sheets',
    link: 'https://docs.google.com/spreadsheets/d/prvi/edit',
  };
  await p.evaluate(
    (data) => localStorage.setItem('nutritionai-training-v1-personal', JSON.stringify(data)),
    t,
  );
  await p.goto('/blocks');
  await button(p, 'Učitaj ranije sačuvan link').click();
  await button(p, 'Učitaj preko linka').click();
  await button(p, 'Sačuvaj i otvori plan').click();
  await button(p, 'Moj blok').click();
  await button(p, 'Dodaj blok').click();
  await input(p, 'Link tabele').fill('https://docs.google.com/spreadsheets/d/prvi/edit#gid=999');
  await button(p, 'Učitaj preko linka').click();
  await expect(p.getByText(/Ova tabela već postoji/)).toBeVisible();
  expect(reads).toBe(1);
  await button(p, 'Nazad').click();
  title = 'Veslanje na sajli';
  await button(p, 'Učitaj ponovo').click();
  await expect(button(p, 'Sačuvaj izmene')).toBeVisible();
  const local = () => p.evaluate(() => JSON.parse(localStorage.getItem('nutritionai-training-v1-personal')!));
  expect((await local()).blocks[0].weeks[0].days[0][0].name).toBe('Čučanj');
  await button(p, 'Sačuvaj izmene').click();
  await expect(button(p, 'Moj blok')).toBeVisible();
  expect((await local()).blocks).toHaveLength(1);
  expect((await local()).blocks[0].weeks[0].days[0][0].name).toBe(title);
  await button(p, 'Moj blok').click();
  await button(p, 'Ukloni blok').click();
  await button(p, 'Ukloni sa uređaja').click();
  await expect(p).toHaveURL(/\/blocks$/);
  await expect(p.getByText('Dodaj prvu tabelu').filter({ visible: true })).toBeVisible();
  expect((await local()).blocks).toHaveLength(0);
  expect((await local()).plan['2']).toEqual(['Veslanje']);
  expect(reads).toBe(2);
});
test('visible rows, day-specific feedback, local notes, and updated weights on the open training page', async ({
  page: p,
}) => {
  let kg = '150';
  await p.route('https://docs.google.com/**', (r) =>
    r.fulfill({ contentType: mime, body: Buffer.from(clientTemplate(kg)) }),
  );
  await p.goto('/file');
  await input(p, 'Naziv bloka').fill('Aktivni blok');
  await input(p, 'Link tabele').fill('https://docs.google.com/spreadsheets/d/proba/edit');
  await button(p, 'Učitaj preko linka').click();
  await button(p, 'Sačuvaj i otvori plan').click();
  await button(p, 'Sreda').click();
  await expect(
    p
      .getByText(/Dan 2 prošao dobro/)
      .filter({ visible: true })
      .last(),
  ).toBeVisible();
  await button(p, 'Ponedeljak').click();
  await expect(button(p, 'Romanian Deadlift')).toContainText('150 kg');
  await expect(button(p, 'Romanian Deadlift')).toContainText('Lako');
  await expect(p.getByText('Competition Bench Press')).toHaveCount(0);
  await expect(
    p
      .getByText(/Pauza 2 min/)
      .filter({ visible: true })
      .last(),
  ).toBeVisible();
  kg = '160';
  await button(p, 'Osveži').click();
  await expect(button(p, 'Romanian Deadlift')).toContainText('160 kg');
  await button(p, 'Započni trening danas').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('160');
  await expect(p.getByRole('textbox', { name: 'Komentar za vežbu' })).toHaveCount(0);
  await button(p, 'Potvrdi seriju').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('127.5');
  await input(p, 'Komentar za vežbu').fill('Moja beleška');
  await p.goto('/training');
  await button(p, 'Sreda').click();
  await expect(p.getByText(/Moja beleška/)).toHaveCount(0);
  await button(p, 'Ponedeljak').click();
  await expect(p.getByText(/Moja beleška/)).toBeVisible();
});
test('a failed Google export falls back to a binary GET for the same sheet, without saving anything early', async ({
  page: p,
}) => {
  const requests: { kind: string; method: string; path: string; key: string | null; auth: boolean }[] = [];
  await p.route('https://docs.google.com/**', async (r) => {
    const req = r.request();
    const url = new URL(req.url());
    requests.push({
      kind: req.resourceType(),
      method: req.method(),
      path: url.pathname,
      key: url.searchParams.get('resourcekey'),
      auth: !!req.headers().authorization || !!req.postData(),
    });
    if (requests.length === 1) return r.abort('failed');
    return r.fulfill({ contentType: mime, body: Buffer.from(clientTemplate('165')) });
  });
  await p.goto('/file?add=1');
  await input(p, 'Link tabele').fill(
    'https://docs.google.com/spreadsheets/d/userSheet/edit?resourcekey=abc#gid=2',
  );
  await expect(p.getByText('Google Sheets · Sve vidljive nedelje')).toBeVisible();
  await button(p, 'Učitaj preko linka').click();
  await expect(button(p, 'Sačuvaj i otvori plan')).toBeVisible();
  await expect(p.getByText(/165 kg/).last()).toBeVisible();
  expect(requests).toEqual(
    ['fetch', 'xhr'].map((kind) => ({
      kind,
      method: 'GET',
      path: '/spreadsheets/d/userSheet/export',
      key: 'abc',
      auth: false,
    })),
  );
  expect(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem('nutritionai-training-v1-personal') ?? '{}').blocks ?? [],
    ),
  ).toEqual([]);
});
test('no retry after cancellation, declined access or throttling', async ({ page: p }) => {
  let status = 403;
  let calls = 0;
  await p.route('https://docs.google.com/**', async (r) => {
    calls++;
    if (!status) return;
    return r.fulfill({ status, body: 'response' });
  });
  await p.goto('/file?add=1');
  await input(p, 'Link tabele').fill('https://docs.google.com/spreadsheets/d/limited/edit');
  await button(p, 'Učitaj preko linka').click();
  await expect(p.getByText(/Tabela nije dostupna bez prijave/)).toBeVisible();
  expect(calls).toBe(1);
  status = 429;
  await button(p, 'Učitaj preko linka').click();
  await expect(p.getByText(/Previše zahteva/)).toBeVisible();
  expect(calls).toBe(2);
  status = 0;
  await button(p, 'Učitaj preko linka').click();
  await expect.poll(() => calls).toBe(3);
  await button(p, 'Prekini učitavanje').click();
  await expect(input(p, 'Link tabele')).toHaveValue('https://docs.google.com/spreadsheets/d/limited/edit');
  await expect(button(p, 'Sačuvaj i otvori plan')).toHaveCount(0);
  expect(calls).toBe(3);
});
test('old caches stay hidden until visible rows load, independent of an active local workout', async ({
  page: p,
}) => {
  const t = freshTraining(false, '2026-10-15');
  const weeks = importPlan(dayWithHiddenRows([]));
  delete weeks[0].visibleRowsOnly;
  const source = {
    name: 'Test plan',
    provider: 'Google Sheets' as const,
    link: 'https://docs.google.com/spreadsheets/d/visible/edit',
    blockId: 'test',
  };
  t.blocks = [{ id: 'test', source, weeks, readAt: Date.parse('2026-10-14T10:00:00Z') }];
  t.source = source;
  t.active = startWorkout('local', '2026-10-15', [moveFor('Mrtvo dizanje', 0)]);
  t.active.moves[0].note = 'Ovo je moj trening';
  await p.evaluate(
    (data) => localStorage.setItem('nutritionai-training-v1-personal', JSON.stringify(data)),
    t,
  );
  await p.goto('/training');
  await expect(p.getByText(/Provera vidljivih redova nije uspela/)).toBeVisible();
  await expect(p.getByText(/3ct Bench Press/)).toHaveCount(0);
  let hidden = [60, 61, 62];
  await p.route('https://docs.google.com/**', (r) =>
    r.fulfill({ contentType: mime, body: Buffer.from(dayWithHiddenRows(hidden)) }),
  );
  await button(p, 'Učitaj ponovo').click();
  await expect(p.getByText(/Vežbe iz plana/).last()).toBeVisible();
  await expect(p.getByText(/Red \d+/)).toHaveCount(0);
  await expect(button(p, 'Romanian Deadlift')).toContainText('85 kg');
  await expect(button(p, 'Hip Thrust')).toContainText('70 kg');
  await expect(p.getByText(/3ct Bench Press/)).toHaveCount(0);
  hidden = [55, 56, 57];
  await button(p, 'Osveži').click();
  await expect(button(p, '3ct Bench Press')).toContainText('65 kg');
  await expect(button(p, 'Paused Deadlift')).toHaveCount(0);
  hidden = [55, 56, 57, 58, 59, 60, 61, 62, 63, 64];
  await button(p, 'Osveži').click();
  await expect(p.getByText(/Nema vidljivih vežbi/).first()).toBeVisible();
  await expect(p.getByText(/3ct Bench Press/)).toHaveCount(0);
  const saved = await p.evaluate(
    () => JSON.parse(localStorage.getItem('nutritionai-training-v1-personal')!).active,
  );
  expect(saved).toEqual(t.active);
});
test('legacy empty session no longer blocks a real day and entered weight is saved against its exact source', async ({
  page: p,
}) => {
  const t = freshTraining(false, '2026-10-14');
  const source = {
    name: 'Moj blok',
    provider: 'Google Sheets' as const,
    link: 'https://docs.google.com/spreadsheets/d/visible/edit',
    blockId: 'test',
  };
  const bytes = clientTemplate('', '', 'Pauza', '140-150');
  t.source = source;
  t.blocks = [{ id: 'test', source, weeks: importPlan(bytes), readAt: Date.parse('2026-10-14T10:00:00Z') }];
  t.active = startWorkout('old', '2026-10-14', []);
  t.active.name = 'Trening';
  await p.route('https://docs.google.com/**', (r) =>
    r.fulfill({ contentType: mime, body: Buffer.from(bytes) }),
  );
  await p.evaluate(
    (data) => localStorage.setItem('nutritionai-training-v1-personal', JSON.stringify(data)),
    t,
  );
  await p.goto('/training');
  await button(p, 'Ponedeljak').click();
  await expect(button(p, 'Romanian Deadlift')).toContainText('Raspon (140–150 kg) · 1 × 5');
  await expect(p.getByText(/Red \d+/)).toHaveCount(0);
  await button(p, 'Započni trening danas').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('');
  await expect(input(p, 'Ponavljanja')).toHaveValue('5');
  await expect(button(p, 'Moj blok')).toBeVisible();
  await expect(p.getByText(/Trenutno nema vidljivih vežbi/)).toHaveCount(0);
  await input(p, 'Težina u kg').fill('142,5');
  await expect(input(p, 'Težina u kg')).toHaveValue('142.5');
  await input(p, 'RPE').fill('6,5');
  await expect(input(p, 'RPE')).toHaveValue('6.5');
  await button(p, 'Potvrdi seriju').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('127.5');
  const current = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem('nutritionai-training-v1-personal')!));
  const data = await current();
  expect(data.active.origin.day).toBe(0);
  expect(data.active.origin.sheet).toBe('Week 1');
  expect(data.active.moves[0].sets[0].kg).toBe(142.5);
  expect(data.active.moves[0].sets[0].rpe).toBe(6.5);
  expect(data.active.moves[0].steps[0].row).toBe(5);
  expect(data.held).toEqual([]);
  await p.goto('/training');
  await button(p, 'Sreda').click();
  await button(p, 'Započni trening danas').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('110');
  expect((await current()).held[0].moves[0].sets[0].kg).toBe(142.5);
  await p.goto('/log');
  await expect(p.getByText('Pauzirani treninzi')).toBeVisible();
  await button(p, 'Romanian Deadlift').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('127.5');
  expect((await current()).active.id).toBe(data.active.id);
  await p.goto('/training');
  await button(p, 'Ponedeljak').click();
  await button(p, 'Nastavi trening').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('127.5');
});

test('skip and refill use the correct plan rows across reloads, reset and undo', async ({ page: p }) => {
  const t = freshTraining(false, '2026-10-14');
  const source = {
    name: 'Probni blok',
    provider: 'Google Sheets' as const,
    link: 'https://docs.google.com/spreadsheets/d/visible/edit',
    blockId: 'skip',
  };
  const bytes = clientTemplate('150', '', 'Pauza', '140-150');
  t.source = source;
  t.blocks = [{ id: 'skip', source, weeks: importPlan(bytes), readAt: Date.parse('2026-10-14T10:00:00Z') }];
  await p.route('https://docs.google.com/**', (r) =>
    r.fulfill({ contentType: mime, body: Buffer.from(bytes) }),
  );
  await p.evaluate(
    (data) => localStorage.setItem('nutritionai-training-v1-personal', JSON.stringify(data)),
    t,
  );
  await p.goto('/training');
  await button(p, 'Ponedeljak').click();
  await button(p, 'Započni trening danas').click();
  await input(p, 'Težina u kg').fill('149');
  await button(p, 'Preskoči seriju').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('127.5');
  await expect(input(p, 'Ponavljanja')).toHaveValue('7');
  await expect(input(p, 'Komentar za vežbu')).toBeVisible();
  await button(p, 'Poništi preskakanje').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('150');
  await button(p, 'Preskoči seriju').click();
  await p.reload();
  await expect(input(p, 'Težina u kg')).toHaveValue('127.5');
  await button(p, 'Potvrdi seriju').click();
  await expect(button(p, 'Izmeni seriju 2, 127.5 kg × 7')).toBeVisible();
  await expect(p.getByText('1 od 2', { exact: true })).toBeVisible();
  await expect(button(p, 'Pregled treninga')).toBeVisible();
  await button(p, 'Popuni preskočenu seriju 1').click();
  await expect(input(p, 'Težina u kg')).toHaveValue('150');
  await button(p, 'Sačuvaj izmenu').click();
  await expect(p.getByText('2 od 2', { exact: true })).toBeVisible();
  await expect(button(p, 'Izmeni seriju 1, 150 kg × 5')).toBeVisible();
  await expect(button(p, 'Izmeni seriju 2, 127.5 kg × 7')).toBeVisible();
  await button(p, 'Poništi seriju').click();
  await button(p, 'Preskoči seriju').click();
  await button(p, 'Resetuj trening').click();
  await button(p, 'Obriši i pokreni ponovo').click();
  await expect(p.getByText('Preskočena', { exact: true })).toHaveCount(0);
  await expect(input(p, 'Težina u kg')).toHaveValue('150');
});
