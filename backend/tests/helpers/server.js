import { createApp } from '../../src/app.js';
import { readConfig } from '../../src/config/env.js';
import { createLogger } from '../../src/utils/logger.js';

export const TEST_KEY = 'gsk_testKEYshouldNEVERappear1234567890';

/** Starts the app on an ephemeral port. Returns { url, close, logs, provider }. */
export async function startServer({ env = {}, provider, guardProvider, translateProvider, transcriber, visionProvider, deadlineMs } = {}) {
  const config = readConfig({
    GROQ_API_KEY: TEST_KEY,
    GROQ_MODEL: 'test-model',
    RATE_LIMIT_MAX_REQUESTS: '1000',
    ALLOWED_ORIGINS: 'https://web.example.com',
    ...env,
  });
  const logs = [];
  const logger = createLogger({ level: 'debug', secrets: [config.groq.apiKey], write: (line) => logs.push(line) });
  const app = createApp({ config, provider, guardProvider, translateProvider, transcriber, visionProvider, logger, deadlineMs });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    logs,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export async function postChat(url, body, { headers = {}, raw } = {}) {
  const res = await fetch(`${url}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: raw ?? JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: res.status, headers: res.headers, json, text };
}
