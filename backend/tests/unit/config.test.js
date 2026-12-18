import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configProblems, readConfig } from '../../src/config/env.js';
import { ConfigError } from '../../src/utils/errors.js';

test('defaults', () => {
  const c = readConfig({});
  assert.equal(c.port, 3000);
  assert.equal(c.host, '0.0.0.0');
  assert.deepEqual(c.allowedOrigins, []);
  assert.equal(c.rateLimit.windowMs, 60000);
  assert.equal(c.rateLimit.max, 20);
  assert.equal(c.groq.apiKey, null);
  assert.equal(c.groq.model, null);
  assert.equal(c.groq.transcribeModel, 'whisper-large-v3-turbo');
  assert.equal(c.groq.transcribeHiGuModel, 'whisper-large-v3'); // Hindi and Gujarati speech
  assert.deepEqual(configProblems(c), ['GROQ_API_KEY is not set', 'GROQ_MODEL is not set']);
});

test('the speech models can be set', () => {
  const c = readConfig({ GROQ_TRANSCRIBE_MODEL: 'whisper-large-v3', GROQ_TRANSCRIBE_HI_GU_MODEL: 'whisper-large-v3-turbo' });
  assert.deepEqual([c.groq.transcribeModel, c.groq.transcribeHiGuModel], ['whisper-large-v3', 'whisper-large-v3-turbo']);
  assert.throws(() => readConfig({ GROQ_TRANSCRIBE_HI_GU_MODEL: 'whisper large' }), ConfigError);
});

test('reads values and defaults the guard model to GROQ_MODEL', () => {
  const c = readConfig({ PORT: '4000', GROQ_API_KEY: 'k', GROQ_MODEL: 'a/b', ALLOWED_ORIGINS: 'https://a.example, http://localhost:8081/' });
  assert.equal(c.port, 4000);
  assert.equal(c.groq.guardModel, 'a/b');
  assert.deepEqual(c.allowedOrigins, ['https://a.example', 'http://localhost:8081']);
  assert.deepEqual(configProblems(c), []);
});

test('rejects bad values', () => {
  assert.throws(() => readConfig({ ALLOWED_ORIGINS: '*' }), ConfigError);
  assert.throws(() => readConfig({ ALLOWED_ORIGINS: 'https://a.example/path' }), ConfigError);
  assert.throws(() => readConfig({ ALLOWED_ORIGINS: 'not a url' }), ConfigError);
  assert.throws(() => readConfig({ PORT: 'abc' }), ConfigError);
  assert.throws(() => readConfig({ PORT: '70000' }), ConfigError);
  assert.throws(() => readConfig({ RATE_LIMIT_MAX_REQUESTS: '0' }), ConfigError);
  assert.throws(() => readConfig({ GROQ_MODEL: 'bad model; drop' }), ConfigError);
  assert.throws(() => readConfig({ TRUST_PROXY: 'everything' }), ConfigError);
});

test('config errors never contain the API key', () => {
  try {
    readConfig({ GROQ_API_KEY: 'gsk_secretvalue123456', PORT: 'x' });
  } catch (e) {
    assert.ok(!e.message.includes('gsk_'));
  }
});
