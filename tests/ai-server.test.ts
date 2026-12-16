import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createHandler } from '../supabase/functions/ai-chat/handler';
import { replySchema, structuredReplyFormat, type Reply } from '../supabase/functions/_shared/contracts';
const user = randomUUID();
const baseReply: Reply = { message: 'Koliko grama?', recommendation: 'Možemo upisati količinu kad je navedeš.', recommendation_basis: 'insufficient_data', clarification: { kind: 'quantity', question: 'Koliko grama?' }, actions: [], proactiveInsight: null, research: null };
const output = (value: unknown) => ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
const request = (requestId = randomUUID(), overrides = {}) => new Request('https://example.test/ai-chat', { method: 'POST', headers: { Authorization: 'Bearer user-jwt', 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId, message: 'Pojeo sam pirinač.', history: [], context: {}, ...overrides }) });
function setup(results: unknown[] = [output(baseReply)], overrides: Record<string, string> = {}, authUser = user) {
  const env: Record<string, string> = { OPENAI_API_KEY: 'test-server-key', OPENAI_MODEL: 'configured-model', AI_ALLOWED_USER_ID: user, SUPABASE_URL: 'https://example.test', SUPABASE_ANON_KEY: 'public-key', ...overrides };
  const calls: Record<string, unknown>[] = [];
  const handler = createHandler({ env: { get: (key) => env[key] }, fetch: (async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).endsWith('/auth/v1/user')) return Response.json({ id: authUser });
    assert.equal(String(url), 'https://api.openai.com/v1/responses');
    assert.equal((init!.headers as Record<string, string>).Authorization, 'Bearer test-server-key');
    calls.push(JSON.parse(init!.body as string)); return Response.json(results[Math.min(calls.length - 1, results.length - 1)]);
  }) as typeof fetch }); return { handler, calls };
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
