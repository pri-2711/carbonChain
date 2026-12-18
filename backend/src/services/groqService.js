// Model provider: Groq's OpenAI-compatible chat completions API.
//
// Provider interface (what the rest of the backend relies on):
//   provider.complete({ messages, temperature, maxTokens, json, signal })
//     → Promise<{ content: string, finishReason: string }>
//   It throws ProviderError for every failure. Error kinds, not provider
//   messages, travel upwards: nothing the provider says reaches a client.
// Another provider can be added by implementing the same function.
//
// The API key is read from configuration only and sent only in the
// Authorization header to the Groq host. It is never logged.

import { ProviderError } from '../utils/errors.js';

const REASONING_MODEL = /gpt-oss/i; // models that accept reasoning_effort / include_reasoning
// Qwen models think unless told not to; with JSON mode the reasoning must be
// hidden or parsed (Groq: reasoning).
const QWEN_MODEL = /qwen/i;

export function retryAfter(res) {
  const v = res.headers.get('retry-after');
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.ceil(n) : undefined;
}

export function kindForStatus(status, providerCode) {
  if (status === 401 || status === 403) return 'auth';
  if (status === 404 || /model_(not_found|decommissioned)|model_not_active/.test(providerCode ?? '')) return 'config';
  if (status === 429) return 'rate_limited'; // includes quota exhaustion
  if (status === 408 || status === 504) return 'timeout';
  if (status >= 500) return 'unavailable';
  return 'bad_request';
}

/**
 * @param {object} options
 * @param {string} options.apiKey
 * @param {string} options.model  from GROQ_MODEL; clients can never choose it
 * @param {number} options.timeoutMs
 * @param {string} options.baseUrl
 * @param {typeof fetch} [options.fetchImpl]
 */
const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(signal.reason);
      },
      { once: true },
    );
  });

export function createGroqProvider({ apiKey, model, timeoutMs, baseUrl, fetchImpl = globalThis.fetch, maxRetryWaitMs = 12_000, maxAttempts = 3 }) {
  if (!apiKey || !model) {
    return {
      name: 'groq',
      model: null,
      async complete() {
        throw new ProviderError('not_configured');
      },
    };
  }
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

  async function completeOnce({ messages, temperature = 0, maxTokens = 800, json = false, signal } = {}) {
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const body = {
      model,
      messages,
      temperature,
      max_completion_tokens: maxTokens,
      stream: false,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
      ...(REASONING_MODEL.test(model) ? { reasoning_effort: 'low', include_reasoning: false } : {}),
      ...(QWEN_MODEL.test(model) ? { reasoning_effort: 'none', reasoning_format: 'hidden' } : {}),
    };

    let res;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
        signal: combined,
      });
    } catch (err) {
      if (timeout.aborted) throw new ProviderError('timeout', { cause: err });
      if (signal?.aborted) throw new ProviderError('aborted', { cause: err });
      throw new ProviderError('network', { cause: err });
    }

    let payload;
    try {
      payload = await res.json();
    } catch (err) {
      if (timeout.aborted) throw new ProviderError('timeout', { cause: err });
      if (signal?.aborted) throw new ProviderError('aborted', { cause: err });
      throw new ProviderError(res.ok ? 'bad_response' : kindForStatus(res.status), { status: res.status });
    }

    if (!res.ok) {
      const providerCode = typeof payload?.error?.code === 'string' ? payload.error.code.slice(0, 60) : undefined;
      throw new ProviderError(kindForStatus(res.status, providerCode), {
        status: res.status,
        providerCode,
        retryAfterSeconds: retryAfter(res),
      });
    }

    const choice = payload?.choices?.[0];
    let content = choice?.message?.content;
    if (typeof content !== 'string') throw new ProviderError('bad_response', { status: res.status });
    content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim(); // reasoning text is never shown
    return { content, finishReason: choice.finish_reason ?? 'unknown' };
  }

  // Groq answers 429 when the account's per-minute request or token budget is
  // used up. A short Retry-After is waited out (at most maxAttempts tries,
  // never past the caller's deadline); anything longer fails at once.
  async function complete(options = {}) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await completeOnce(options);
      } catch (err) {
        const waitMs = err.kind === 'rate_limited' ? (err.retryAfterSeconds ?? 2) * 1000 : null;
        if (waitMs === null || attempt >= maxAttempts || waitMs > maxRetryWaitMs) throw err;
        try {
          await sleep(waitMs + 250, options.signal);
        } catch {
          throw err;
        }
      }
    }
  }

  return { name: 'groq', model, complete };
}
