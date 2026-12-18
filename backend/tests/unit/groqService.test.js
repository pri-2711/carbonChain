// Groq provider with a fake fetch: request shape, error mapping, retries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGroqProvider } from '../../src/services/groqService.js';
import { ProviderError } from '../../src/utils/errors.js';

const KEY = 'gsk_unitTESTkey000000000000';
const base = { apiKey: KEY, model: 'some/model', timeoutMs: 200, baseUrl: 'https://api.groq.test/openai/v1' };

function fakeFetch(responder) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return responder(calls.length, init);
  };
  fn.calls = calls;
  return fn;
}
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const ok = (content) => json(200, { choices: [{ message: { content }, finish_reason: 'stop' }] });

async function kindOf(promise) {
  try {
    await promise;
  } catch (e) {
    assert.ok(e instanceof ProviderError);
    assert.ok(!String(e.message).includes(KEY));
    return e.kind;
  }
  return 'no error';
}

test('sends the configured model, key in the header only, JSON mode on request', async () => {
  const f = fakeFetch(() => ok('{"a":1}'));
  const p = createGroqProvider({ ...base, fetchImpl: f });
  const r = await p.complete({ messages: [{ role: 'user', content: 'hi' }], json: true, maxTokens: 50 });
  assert.equal(r.content, '{"a":1}');
  const { url, init, body } = f.calls[0];
  assert.equal(url, 'https://api.groq.test/openai/v1/chat/completions');
  assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(body.model, 'some/model');
  assert.deepEqual(body.response_format, { type: 'json_object' });
  assert.ok(!JSON.stringify(body).includes(KEY));
});

test('reasoning options only for gpt-oss models; <think> text removed', async () => {
  const f = fakeFetch(() => ok('<think>secret reasoning</think>Answer'));
  const r = await createGroqProvider({ ...base, model: 'openai/gpt-oss-120b', fetchImpl: f }).complete({ messages: [] });
  assert.equal(r.content, 'Answer');
  assert.equal(f.calls[0].body.reasoning_effort, 'low');
  assert.equal(f.calls[0].body.include_reasoning, false);
  const g = fakeFetch(() => ok('x'));
  await createGroqProvider({ ...base, fetchImpl: g }).complete({ messages: [] });
  assert.equal(g.calls[0].body.reasoning_effort, undefined);
});

test('maps HTTP errors to kinds without exposing provider text', async () => {
  const cases = [
    [401, 'auth'],
    [403, 'auth'],
    [404, 'config'],
    [400, 'bad_request'],
    [500, 'unavailable'],
    [503, 'unavailable'],
  ];
  for (const [status, kind] of cases) {
    const p = createGroqProvider({ ...base, fetchImpl: fakeFetch(() => json(status, { error: { message: `bad key ${KEY}`, code: 'x' } })) });
    assert.equal(await kindOf(p.complete({ messages: [] })), kind, String(status));
  }
  const decommissioned = createGroqProvider({ ...base, fetchImpl: fakeFetch(() => json(400, { error: { code: 'model_decommissioned' } })) });
  assert.equal(await kindOf(decommissioned.complete({ messages: [] })), 'config');
});

// AbortSignal.timeout uses an unreferenced timer, so keep the test process alive.
const keepAlive = () => {
  const t = setTimeout(() => {}, 10_000);
  return () => clearTimeout(t);
};

test('timeout', async () => {
  const release = keepAlive();
  const p = createGroqProvider({
    ...base,
    timeoutMs: 50,
    fetchImpl: (url, init) =>
      new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))),
  });
  assert.equal(await kindOf(p.complete({ messages: [] })), 'timeout');
  release();
});

test('caller abort is reported as aborted', async () => {
  const ac = new AbortController();
  const p = createGroqProvider({
    ...base,
    timeoutMs: 5000,
    fetchImpl: (url, init) =>
      new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))),
  });
  const pending = p.complete({ messages: [], signal: ac.signal });
  ac.abort();
  assert.equal(await kindOf(pending), 'aborted');
});

test('network failure and unreadable responses', async () => {
  const net = createGroqProvider({ ...base, fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  assert.equal(await kindOf(net.complete({ messages: [] })), 'network');
  const html = createGroqProvider({ ...base, fetchImpl: async () => new Response('<html>', { status: 200 }) });
  assert.equal(await kindOf(html.complete({ messages: [] })), 'bad_response');
  const empty = createGroqProvider({ ...base, fetchImpl: async () => json(200, { choices: [] }) });
  assert.equal(await kindOf(empty.complete({ messages: [] })), 'bad_response');
});

test('rate limit: retries after a short Retry-After, then succeeds', async () => {
  const f = fakeFetch((n) => (n === 1 ? json(429, { error: { code: 'rate_limit_exceeded' } }, { 'retry-after': '0' }) : ok('fine')));
  const p = createGroqProvider({ ...base, fetchImpl: f });
  const r = await p.complete({ messages: [] });
  assert.equal(r.content, 'fine');
  assert.equal(f.calls.length, 2);
});

test('rate limit / quota: a long Retry-After fails at once with the wait time', async () => {
  const f = fakeFetch(() => json(429, { error: { code: 'rate_limit_exceeded' } }, { 'retry-after': '60' }));
  const p = createGroqProvider({ ...base, fetchImpl: f });
  try {
    await p.complete({ messages: [] });
    assert.fail('should throw');
  } catch (e) {
    assert.equal(e.kind, 'rate_limited');
    assert.equal(e.retryAfterSeconds, 60);
  }
  assert.equal(f.calls.length, 1);
});

test('rate limit: gives up after maxAttempts', async () => {
  const f = fakeFetch(() => json(429, {}, { 'retry-after': '0' }));
  const p = createGroqProvider({ ...base, fetchImpl: f, maxAttempts: 3 });
  assert.equal(await kindOf(p.complete({ messages: [] })), 'rate_limited');
  assert.equal(f.calls.length, 3);
});

test('missing credentials: never calls the network', async () => {
  let called = false;
  const p = createGroqProvider({ ...base, apiKey: null, fetchImpl: async () => { called = true; } });
  assert.equal(await kindOf(p.complete({ messages: [] })), 'not_configured');
  assert.equal(called, false);
});
