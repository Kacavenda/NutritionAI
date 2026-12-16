import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { Action, AIRequest, Reply, FoodPayload } from '../../supabase/functions/_shared/contracts';
const day = '2026-10-15';
const base: Reply = { message: 'Evo obrađenog unosa.', actions: [], recommendation: 'Na osnovu dostupnih unosa možemo pratiti ostatak dana.', recommendation_basis: 'current_context', clarification: null, proactiveInsight: null, research: null };
const payload = (text: string, extra: Partial<FoodPayload> = {}): FoodPayload => ({ title: 'Belo meso', date: day, quantity: 200, unit: 'g', meal: null, plain_water: false, nutrients: { energy_kcal: 220, protein_g: 46, carbs_g: 0, fat_g: 3, potassium_mg: null, sodium_mg: null, magnesium_mg: null }, source_type: 'ai_estimate', source_id: null, source_url: null, confidence: 0.6, quantity_source: 'explicit', evidence: text, preparation: 'unknown', ...extra });
async function setup(page: Page, respond: (body: AIRequest) => Reply | Promise<Reply>) {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-10-15T10:00:00Z'));
  const user = { id: randomUUID(), aud: 'authenticated', role: 'authenticated', email: 'test@example.test', created_at: '2026-10-15T00:00:00Z', app_metadata: {}, user_metadata: {} };
  const jwt = `${Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: user.id, exp: 1999999999 })).toString('base64url')}.testsignature`;
  let revision = 0;
  const acknowledged = new Map<string, number>();
  await page.route('https://nutritionai.test/**', async (route) => {
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } }); return; }
    if (route.request().url().includes('/auth/v1/')) { await route.fulfill({ json: { access_token: jwt, refresh_token: randomUUID(), token_type: 'bearer', expires_in: 3600, expires_at: 1999999999, user } }); return; }
    if (route.request().url().includes('/rest/v1/rpc/nutritionai_pull')) return route.fulfill({ json: [] });
    if (route.request().url().includes('/rest/v1/rpc/nutritionai_push')) {
      const changes = route.request().postDataJSON().p_changes as { operation_id:string }[];
      return route.fulfill({ json: changes.map(({operation_id}) => {
        if (!acknowledged.has(operation_id)) acknowledged.set(operation_id, ++revision);
        return { operation_id, rev: acknowledged.get(operation_id) };
      }) });
    }
    if (route.request().method() === 'GET') {
      expect(route.request().headers().authorization).toBe(`Bearer ${jwt}`);
      return route.fulfill({ json: { ready: true } });
    }
    const body = route.request().postDataJSON() as AIRequest;
    expect(route.request().headers().authorization).toBe(`Bearer ${jwt}`);
    const reply = await respond(body);
    await route.fulfill({ json: { requestId: body.requestId, reply, sources: [], webUsed: false } });
  });
  await page.goto('/nutrition'); await page.getByRole('button', { name: 'Otvori moj dnevnik', exact: true }).click();
  await page.goto('/ai-settings'); await page.getByRole('textbox', { name: 'Email', exact: true }).fill(user.email);
  await page.getByRole('textbox', { name: 'Lozinka', exact: true }).fill('browser-fixture-only'); await page.getByRole('button', { name: 'Prijavi se', exact: true }).click();
  await expect(page.getByText(`Prijavljen: ${user.email}`, { exact: true })).toBeVisible();
  await page.goto('/ai'); return errors;
}
async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Poruka AI asistentu' }).fill(text); await page.getByRole('button', { name: 'Pošalji', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Prekini zahtev', exact: true })).toHaveCount(0);
}
async function state(page: Page) { return page.evaluate(() => JSON.parse(localStorage.getItem('nutritionai-web-personal-v1')!)); }

test('A–I: connected chat applies, clarifies, estimates, confirms deletion and undoes across reload', async ({ page }) => {
  const errors = await setup(page, (req) => {
    const text = req.message; let actions: Action[] = [];
    if (text === 'Pojeo sam pirinač.') return { ...base, message: 'Količina nije poznata.', clarification: { kind: 'quantity', question: 'Koliko otprilike grama?' } };
    if (text.startsWith('Ne znam')) actions = [{ type: 'add_food', payload: payload('Pojeo sam pirinač.', { title: 'Pirinač', quantity: 150, quantity_source: 'estimated_after_unknown' }) }];
    else if (text.includes('vode')) actions = [{ type: 'add_beverage', payload: payload(text, { title: 'Voda', quantity: 500, unit: 'ml', plain_water: true }) }];
    else if (text.includes('mleka')) actions = [{ type: 'add_beverage', payload: payload(text, { title: 'Mleko', quantity: 500, unit: 'ml' }) }];
    else if (text.startsWith('Jutros')) actions = [{ type: 'add_weight', payload: { date: day, weight_kg: 92.4, period: 'morning', evidence: text } }];
    else if (text.startsWith('Pred spavanje')) actions = [{ type: 'add_weight', payload: { date: day, weight_kg: 94.1, period: 'night', evidence: text } }];
    else if (text.includes('bloated')) actions = [{ type: 'add_symptom', payload: { date: day, category: 'bloating', original_text: text } }];
    else if (text.startsWith('Obriši')) { const row = (req.context.consumption as { id: string; title: string; local_revision: number }[]).find((r) => r.title === 'Belo meso')!; actions = [{ type: 'propose_delete', payload: { target_id: row.id, expected_revision: row.local_revision, entity: 'consumption' } }]; }
    else actions = [{ type: 'add_food', payload: payload(text) }];
    return { ...base, actions };
  });
  await send(page, 'Pojeo sam 200g belog mesa.'); await expect(page.getByText('✓ Dodato', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${process.env.AI_SCREENSHOT_DIR ?? 'docs/screenshots'}/ai-chat-light.png` });
  await page.getByRole('tab', { name: 'Početna', exact: true }).click(); await expect(page.getByTestId('calorie-ring')).toHaveAttribute('aria-label', '220 kilokalorija');
  await page.getByTestId('ai-orb').filter({ visible: true }).click(); await page.getByRole('button', { name: 'Poništi', exact: true }).click();
  await expect(page.getByText('Poništeno', { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Zatvori AI razgovor' }).click(); await expect(page.getByTestId('calorie-ring')).toHaveAttribute('aria-label', '0 kilokalorija');
  await page.goto('/ai'); await send(page, 'Pojeo sam 200g belog mesa.');
  await send(page, 'Pojeo sam pirinač.'); await expect(page.getByText('Koliko otprilike grama?', { exact: true })).toBeVisible();
  const count = (await state(page)).entries.length;
  await send(page, 'Ne znam koliko je bilo, standardna porcija.');
  expect((await state(page)).entries.length).toBe(count + 1);
  await expect(page.getByText(/PROCENA ·/).last()).toBeVisible();
  await send(page, 'Popio sam 500ml vode.'); await send(page, 'Popio sam 500ml mleka.');
  await page.goto('/hydration'); await expect(page.getByTestId('journal-total').filter({ visible: true })).toHaveText('1.000 ml');
  await page.goto('/'); await expect(page.getByTestId('calorie-ring')).toHaveAttribute('aria-label', '660 kilokalorija');
  await page.goto('/ai'); await send(page, 'Jutros sam imao 92.4kg.'); await send(page, 'Pred spavanje 94.1kg.');
  await page.goto('/weight'); await expect(page.getByTestId('morning-latest')).toHaveText('92,4 kg'); await expect(page.getByText('94,1 kg · Večernje')).toBeVisible();
  await page.goto('/ai'); await send(page, 'Danas sam baš bloated.'); expect((await state(page)).symptoms[0].original_text).toBe('Danas sam baš bloated.');
  await send(page, 'Obriši ono belo meso.'); await expect(page.getByText('Čeka tvoju potvrdu')).toBeVisible();
  expect((await state(page)).entries.filter((r: { title: string; deleted_at: string | null }) => r.title === 'Belo meso' && !r.deleted_at)).toHaveLength(1);
  await page.screenshot({ path: `${process.env.AI_SCREENSHOT_DIR ?? 'docs/screenshots'}/ai-confirmation.png` });
  await page.getByRole('button', { name: 'Potvrdi promenu', exact: true }).click(); await expect(page.getByText('✓ Obrisano')).toBeVisible();
  await page.reload(); await page.getByRole('button', { name: 'Poništi', exact: true }).last().click();
  expect((await state(page)).entries.filter((r: { title: string; deleted_at: string | null }) => r.title === 'Belo meso' && !r.deleted_at)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('high insight bubble is shown once; modal return, dismissal and dark small-screen composer', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 }); await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await setup(page, () => ({ ...base, proactiveInsight: { priority: 'high', text: 'Za danas još nema zabeleženih obroka.', evidence_ids: [] } }));
  await send(page, 'Kako stojim danas?'); await page.getByRole('tab', { name: 'Početna', exact: true }).click();
  await expect(page.getByTestId('ai-insight-bubble').filter({ visible: true })).toBeVisible();
  await page.screenshot({ path: `${process.env.AI_SCREENSHOT_DIR ?? 'docs/screenshots'}/ai-orb-dark.png` });
  await page.getByRole('button', { name: 'Sakrij AI uvid', exact: true }).click();
  await page.reload(); await expect(page.getByTestId('ai-insight-bubble').filter({ visible: true })).toHaveCount(0); await expect(page.getByTestId('ai-unread-dot').filter({ visible: true })).toHaveCount(0);
  await page.getByTestId('ai-orb').filter({ visible: true }).click(); await expect(page.getByRole('button', { name: 'Pošalji', exact: true })).toBeInViewport();
  await page.screenshot({ path: `${process.env.AI_SCREENSHOT_DIR ?? 'docs/screenshots'}/ai-chat-dark.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('failed response retries same request id without duplicate messages or writes', async ({ page }) => {
  const ids: string[] = []; await setup(page, (req) => { ids.push(req.requestId); return ids.length === 1 ? { message: 'malformed' } as Reply : { ...base, actions: [{ type: 'add_food', payload: payload(req.message) }] }; });
  await send(page, 'Pojeo sam 200g belog mesa.'); await expect(page.getByRole('button', { name: 'Pokušaj ponovo', exact: true })).toBeVisible();
  await expect(page.getByText('AI odgovor nije validan. Podaci nisu promenjeni.', {exact:true})).toHaveCount(1);
  await expect(page.getByRole('textbox', { name:'Poruka AI asistentu' })).toHaveValue('');
  await page.getByRole('button', { name: 'Pokušaj ponovo', exact: true }).click(); await expect(page.getByText('✓ Dodato', { exact: true })).toBeVisible();
  expect(ids).toHaveLength(2); expect(ids[0]).toBe(ids[1]); expect((await state(page)).entries).toHaveLength(1); expect((await state(page)).ai.turns).toHaveLength(1);
});


test('automatic transfer after sign-in, offline retry, reload and sign-out lock', async ({ page }) => {
  const errors = await setup(page, () => base);
  const owner = (await state(page)).ai.ownerId;
  const writes: unknown[]=[];
  let offline=true;
  await page.route('https://nutritionai.test/rest/v1/rpc/nutritionai_push', async route => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const req = route.request().postDataJSON();
    expect(req.p_owner).toBe(owner);
    const change = req.p_changes[0];
    writes.push(change);
    if (offline) return route.fulfill({status:503,json:{code:'offline'}});
    return route.fulfill({ json:[{ operation_id:change.operation_id,rev:1 }] });
  });
  await page.goto('/goals');
  await page.getByRole('textbox', { name:'Kalorije (kcal)' }).fill('2400');
  await page.getByRole('button', {name:'Sačuvaj ciljeve'}).click();
  await expect.poll(async () => (await state(page)).goals.energy).toBe(2400);
  await expect.poll(() => writes.length).toBeGreaterThan(0);
  offline=false;
  await expect.poll(async () => (await state(page)).checkpoint?.rows['goals/current']?.rev,{timeout:10000}).toBe(1);
  expect(writes[0]).toEqual(writes.at(-1));
  expect(writes[0]).toMatchObject({ kind:'goals',base:0,body:{energy:2400} });
  await page.goto('/ai-settings');
  await page.getByRole('button', {name:'Odjavi se',exact:true}).click();
  await expect(page.getByText('Privatni dnevnik',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText('Privatni dnevnik',{exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});


test('private model check and fresh journal before chat, no generation on a failed sync', async ({ page }) => {
  const requests: AIRequest[] = [];
  const errors = await setup(page, request => { requests.push(request); return base; });
  await page.goto('/ai-settings');
  await page.getByRole('button',{name:'Proveri AI vezu'}).click();
  await expect(page.getByText('Baza je dostupna i model je vidljiv. Stanje API kredita se proverava zasebno.')).toBeVisible();
  await page.goto('/ai');
  let online = false;
  await page.route('https://nutritionai.test/rest/v1/rpc/nutritionai_pull', async route => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (!online) return route.fulfill({ status: 403, json: { code: '42501' } });
    const { p_after } = route.request().postDataJSON();
    await route.fulfill({ json: p_after < 7 ? [{ kind:'goals', item_id:'current', rev:7,
      body: { energy:2350, protein:null, carbs:null, fat:null, fluids:2000 } }] : [] });
  });
  await send(page, 'Koliki je moj cilj?');
  await expect(page.getByText(/Ne mogu da osvežim dnevnik/)).toBeVisible();
  expect(requests).toHaveLength(0);
  await expect(page.getByRole('textbox', { name:'Poruka AI asistentu' })).toHaveValue('Koliki je moj cilj?');
  online = true;
  await send(page, 'Koliki je moj cilj?');
  await expect(page.getByText(base.message)).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].context.goals).toMatchObject({ energy:2350, fluids:2000 });
  expect(errors).toEqual([]);
});


test('retrying the previous hydration question uses the same chat turn and sends no personal context', async ({page}) => {
  const message = 'Koliko sam danas uneo tečnosti i koliko je voda';
  const calls:AIRequest[]=[];
  const errors=await setup(page, request => {
    calls.push(request);
    return calls.length === 1 ? { message:'invalid' } as Reply : {
      ...base,message:'Danas je u dnevniku zabeleženo 1.500 ml tečnosti. Sve je obična voda.',recommendation:'',
    };
  });
  await send(page,message);
  await page.getByRole('button',{name:'Pokušaj ponovo',exact:true}).click();
  await expect(page.getByText(/Sve je obična voda/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Pokušaj ponovo'})).toHaveCount(0);
  expect(calls).toHaveLength(2);
  expect(calls[0]).toEqual({ requestId:calls[1].requestId,message,context:{},history:[] });
  expect(calls[0]).toEqual(calls[1]);
  const journal = await state(page);
  expect(journal.ai.turns).toHaveLength(1); expect(journal.entries).toHaveLength(0);
  expect(journal.ai.turns[0].receipts).toEqual([]);
  expect(errors).toEqual([]);
});
