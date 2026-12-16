import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createHandler } from '../supabase/functions/ai-chat/handler';
import { replySchema, structuredReplyFormat, type Reply } from '../supabase/functions/_shared/contracts';
const user = randomUUID();
const baseReply: Reply = { message: 'Koliko grama?', recommendation: 'Možemo upisati količinu kad je navedeš.', recommendation_basis: 'insufficient_data', clarification: { kind: 'quantity', question: 'Koliko grama?' }, actions: [], proactiveInsight: null, research: null };
const output = (value: unknown) => ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
const request = (requestId = randomUUID(), overrides = {}) => new Request('https://example.test/ai-chat', { method: 'POST', headers: { Authorization: 'Bearer user-jwt', 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId, message: 'Pojeo sam pirinač.', history: [], context: {}, ...overrides }) });
function setup(results: unknown[] = [output(baseReply)], overrides: Record<string, string> = {}, authUser = user, dbStatus = 200) {
  const env: Record<string, string> = { OPENAI_API_KEY: 'test-server-key', OPENAI_MODEL: 'configured-model', AI_ALLOWED_USER_ID: user, SUPABASE_URL: 'https://example.test', SUPABASE_ANON_KEY: 'public-key', ...overrides };
  const calls: Record<string, unknown>[] = [];
  const reads: URL[] = [];
  const handler = createHandler({ env: { get: (key) => env[key] }, fetch: (async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).endsWith('/auth/v1/user')) return Response.json({ id: authUser });
    if (String(url).startsWith('https://example.test/rest/v1/')) {
      const target = new URL(String(url)); reads.push(target);
      assert.equal((init!.headers as Record<string,string>).Authorization, 'Bearer user-jwt');
      assert.equal((init!.headers as Record<string,string>).apikey, 'public-key');
      if (dbStatus !== 200) return Response.json({}, { status: dbStatus });
      if (target.pathname.endsWith('/rpc/nutritionai_pull')) {
        assert.deepEqual(JSON.parse(String(init!.body)), { p_owner: user, p_after: Number.MAX_SAFE_INTEGER });
        return Response.json([]);
      }
      assert.equal(target.searchParams.get('user_id'), 'eq.' + user);
      assert.match(target.searchParams.get('local_date')!, /^eq\.\d{4}-\d{2}-\d{2}$/);
      assert.ok(!init!.method || init!.method === 'GET');
      return Response.json(target.pathname.endsWith('daily_hydration_totals')
        ? [{ all_fluid_ml: 420, plain_water_ml: 250, unexpected: 'must not leak' }] : []);
    }
    if (String(url).startsWith('https://api.openai.com/v1/models/')) {
      assert.equal(init?.body, undefined);
      assert.equal((init!.headers as Record<string, string>).Authorization, 'Bearer test-server-key');
      return Response.json({ id: env.OPENAI_MODEL });
    }
    assert.equal(String(url), 'https://api.openai.com/v1/responses');
    assert.equal((init!.headers as Record<string, string>).Authorization, 'Bearer test-server-key');
    calls.push(JSON.parse(init!.body as string)); const result = results[Math.min(calls.length - 1, results.length - 1)]; return result instanceof Response ? result : Response.json(result);
  }) as typeof fetch }); return { handler, calls, reads };
}
test('Edge uses configurable Responses model, strict structured outputs, bounded history and store:false; retry dedup', async () => {
  const { handler, calls } = setup(); const id = randomUUID();
  const [a, b] = await Promise.all([handler(request(id)), handler(request(id))]);
  assert.equal(a.status, 200); assert.equal(b.status, 200); assert.equal(calls.length, 1);
  assert.equal(calls[0].model, 'configured-model'); assert.equal(calls[0].store, false); assert.equal(calls[0].tools, undefined);
  assert.deepEqual(calls[0].text, { format: structuredReplyFormat });
  const body = await a.json(); assert.equal(body.webUsed, false); replySchema.parse(body.reply);
  assert.equal(JSON.stringify(body).includes('test-server-key'), false);
});
test('Edge requires authenticated allowlisted user and server config; rejects malformed/oversized input', async () => {
  assert.equal((await setup([], { OPENAI_MODEL: '' }).handler(request())).status, 503);
  assert.equal((await setup([], {}, randomUUID()).handler(request())).status, 403);
  const { handler, calls } = setup();
  assert.equal((await handler(new Request('https://example.test', { method: 'POST' }))).status, 401);
  assert.equal((await handler(request(undefined, { message: 'a'.repeat(2001) }))).status, 400);
  assert.equal((await handler(request(undefined, { context: { huge: 'x'.repeat(100_000) } }))).status, 413);
  assert.equal((await handler(new Request('https://example.test', { method: 'POST', headers: { Authorization: 'Bearer user-jwt' }, body: '{' }))).status, 400);
  assert.equal(calls.length, 0);
});
test('Edge rejects invalid model output/refusal/incomplete results with no actions or secrets exposed', async () => {
  for (const value of [output({ message: 'incomplete schema' }), { status: 'incomplete', output: [] }, { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] }]) {
    const response = await setup([value]).handler(request()); assert.ok([422, 502].includes(response.status));
    const body = await response.json(); assert.equal(body.reply, undefined); assert.equal(JSON.stringify(body).includes('test-server-key'), false);
  }
});
test('web research only when requested and enabled; citation attribution retained and research cannot write', async () => {
  const first = { ...baseReply, clarification: null, research: { query: 'Current sports nutrition evidence', reason: 'current_information' } };
  const research = { status: 'completed', output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: 'Evidence summary', annotations: [{ type: 'url_citation', url: 'https://ods.od.nih.gov/factsheets/list-all/', title: 'NIH' }] }] }] };
  const last = { ...baseReply, clarification: null, recommendation_basis: 'web', research: null };
  const enabled = setup([output(first), research, output(last)], { AI_WEB_SEARCH_ENABLED: 'true' });
  const response = await enabled.handler(request()); assert.equal(response.status, 200); const body = await response.json();
  assert.equal(enabled.calls.length, 3); assert.equal(body.webUsed, true); assert.equal(body.sources[0].title, 'NIH'); assert.deepEqual(body.reply.actions, []);
  assert.equal((enabled.calls[1].tools as { type: string }[])[0].type, 'web_search');
  const disabled = setup([output(first)]); await disabled.handler(request()); assert.equal(disabled.calls.length, 1);
});
test('request rate bound rejects the thirteenth fresh request before OpenAI', async () => {
  const { handler, calls } = setup(); for (let i = 0; i < 12; i++) assert.equal((await handler(request())).status, 200);
  assert.equal((await handler(request())).status, 429); assert.equal(calls.length, 12);
});


test('only owner aggregates are attached and the two views of hydration are never summed', async () => {
  const { handler, calls, reads } = setup();
  const result = await handler(request(undefined, { context: { todayTotals: { fluidMl: 420 } } }));
  assert.equal(result.status, 200);
  assert.equal(reads.length, 3);
  const content = (calls[0].input as { content: string }[])[0].content;
  const { localContext, syncedTotals } = JSON.parse(content);
  assert.equal(localContext.todayTotals.fluidMl, 420);
  assert.deepEqual(syncedTotals.hydration, { all_fluid_ml: 420, plain_water_ml: 250 });
  assert.equal(content.includes(user), false);
  assert.equal(content.includes('must not leak'), false);
});
test('AI cannot access a different owner or continue when the journal cannot be checked', async () => {
  const denied = setup([], {}, randomUUID());
  assert.equal((await denied.handler(request())).status, 403);
  assert.equal(denied.reads.length, 0);
  for (const status of [403, 500]) {
    const { handler, calls } = setup([], {}, user, status);
    assert.equal((await handler(request())).status, status === 403 ? 403 : 503);
    assert.equal(calls.length, 0);
  }
});
test('connection check authenticates, checks both views and model access without sending a prompt', async () => {
  const { handler, calls, reads } = setup();
  assert.equal((await handler(new Request('https://example.test/ai-chat'))).status, 401);
  const response = await handler(new Request('https://example.test/ai-chat', { headers: { Authorization: 'Bearer user-jwt' } }));
  assert.deepEqual(await response.json(), { ready: true });
  assert.equal(reads.length, 3); assert.equal(calls.length, 0);
});
test('API quota and credential failures are distinct, without exposing provider errors', async () => {
  for (const [status, label] of [[429,'kvotu'],[401,'ključ']] as const) {
    const result = Response.json({ error: { code: status === 429 ? 'insufficient_quota' : 'invalid_api_key', message: 'private details' } }, { status });
    const response = await setup([result]).handler(request());
    assert.equal(response.status, 503);
    const { error } = await response.json();
    assert.ok(error.includes(label)); assert.ok(!error.includes('private details'));
  }
});

test('model access, region and endpoint permissions have distinct safe diagnostics', async () => {
  for (const [code, status, label] of [['model_not_found',404,'Model nije dostupan'], ['unsupported_country_region_territory',403,'region'], ['permission_denied',403,'/v1/responses']] as const) {
    const result = Response.json({ error: { code, message: 'private details' } }, { status });
    const response = await setup([result]).handler(request());
    const { error } = await response.json();
    assert.ok(error.includes(label)); assert.ok(!error.includes('private details'));
  }
});


test('hydration questions read the synced owner projection once, without model access or writes', async () => {
  const { handler, calls, reads } = setup([], { OPENAI_API_KEY: '', OPENAI_MODEL: '' });
  const id = randomUUID();
  const response = await handler(request(id,{ message: 'Koliko sam danas uneo tečnosti i koliko je voda', context:{todayTotals:{fluidMl:999}} }));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.requestId,id);
  const result = replySchema.parse(data.reply);
  assert.match(result.message, /420 ml.*250 ml.*170 ml/);
  assert.deepEqual(result.actions, []);
  assert.equal(reads.length, 3);
  assert.equal(calls.length, 0);
  const other = setup([],{},randomUUID());
  assert.equal((await other.handler(request(undefined,{ message:'Koliko sam popio vode?' }))).status,403);
  assert.equal(other.reads.length, 0);
  const denied = setup([],{},user,403);
  assert.equal((await denied.handler(request(undefined,{message:'Koliko sam popio vode?'}))).status,403);
  assert.equal(denied.calls.length, 0);
});
test('429 errors distinguish billing, request limits and cooldowns and never disclose provider details', async () => {
  for (const [code,type,wait,label] of [
    ['credit_balance_exhausted','insufficient_quota','60','kredit je potrošen'],
    ['organization_spend_limit_exceeded','insufficient_quota',null,'limit potrošnje'],
    ['project_spend_limit_exceeded',null,null,'limit potrošnje'],
    [null,'insufficient_quota',null,'kvotu'],
    ['rate_limit_exceeded','tokens','12','za 12 s'],
    ['slow_down',null,null,'privremeno'],
    [null,null,null,'kredit i limite'],
  ] as const) {
    const provider = Response.json({ error:{code,type,message:'private details'} },{status:429, headers:wait ? {'Retry-After':wait} : {}});
    const {handler,calls} = setup([provider]);
    const response = await handler(request());
    assert.ok([429,503].includes(response.status));
    const body = await response.json();
    assert.ok(body.error.includes(label)); assert.ok(!body.error.includes('private details'));
    assert.equal(body.reply, undefined); assert.equal(calls.length,1);
  }
});
