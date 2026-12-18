// Reads and checks configuration from environment variables (backend/.env).
// Nothing here is ever sent to a client. /health does not reveal it either.

import { existsSync } from 'node:fs';
import { ConfigError } from '../utils/errors.js';

/** Loads KEY=value lines from a .env file into process.env, if the file exists. */
export function loadEnvFile(path) {
  if (!existsSync(path)) return false;
  process.loadEnvFile(path); // Node 20.12+; does not override variables already set
  return true;
}

function int(env, name, fallback, { min, max }) {
  const raw = (env[name] ?? '').trim();
  if (raw === '') return fallback;
  if (!/^\d+$/.test(raw)) throw new ConfigError(`${name} must be a whole number.`);
  const n = Number(raw);
  if (n < min || n > max) throw new ConfigError(`${name} must be between ${min} and ${max}.`);
  return n;
}

function origins(raw) {
  const list = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of list) {
    if (o === '*') throw new ConfigError('ALLOWED_ORIGINS cannot be "*". List each allowed origin.');
    let url;
    try {
      url = new URL(o);
    } catch {
      throw new ConfigError(`ALLOWED_ORIGINS contains an invalid origin: ${o}`);
    }
    if (!/^https?:$/.test(url.protocol) || url.origin !== o.replace(/\/$/, '')) {
      throw new ConfigError(`ALLOWED_ORIGINS entries must be origins like https://app.example.com, not ${o}`);
    }
  }
  return [...new Set(list.map((o) => o.replace(/\/$/, '')))];
}

function trustProxy(raw) {
  const v = (raw ?? '').trim();
  if (v === '' || v === 'false' || v === '0') return false;
  if (/^\d+$/.test(v)) return Number(v);
  if (v === 'true') return true;
  if (/^(loopback|linklocal|uniquelocal)(\s*,\s*(loopback|linklocal|uniquelocal))*$/.test(v)) return v;
  throw new ConfigError('TRUST_PROXY must be empty, a number of proxies, true, or loopback/linklocal/uniquelocal.');
}

/** @returns {Readonly<object>} the validated configuration */
export function readConfig(env = process.env) {
  const apiKey = (env.GROQ_API_KEY ?? '').trim();
  const model = (env.GROQ_MODEL ?? '').trim();
  const guardModel = (env.GROQ_GUARD_MODEL ?? '').trim();
  const transcribeModel = (env.GROQ_TRANSCRIBE_MODEL ?? '').trim();
  const transcribeHiGuModel = (env.GROQ_TRANSCRIBE_HI_GU_MODEL ?? '').trim();
  const visionModel = (env.GROQ_VISION_MODEL ?? '').trim();
  const translateModel = (env.GROQ_TRANSLATE_MODEL ?? '').trim();
  for (const [name, value] of [
    ['GROQ_MODEL', model],
    ['GROQ_GUARD_MODEL', guardModel],
    ['GROQ_TRANSCRIBE_MODEL', transcribeModel],
    ['GROQ_TRANSCRIBE_HI_GU_MODEL', transcribeHiGuModel],
    ['GROQ_VISION_MODEL', visionModel],
    ['GROQ_TRANSLATE_MODEL', translateModel],
  ]) {
    if (value && !/^[A-Za-z0-9._:/-]{1,128}$/.test(value)) throw new ConfigError(`${name} is not a valid model id.`);
  }

  return Object.freeze({
    nodeEnv: env.NODE_ENV || 'development',
    port: int(env, 'PORT', 3000, { min: 1, max: 65535 }),
    host: (env.HOST ?? '').trim() || '0.0.0.0',
    allowedOrigins: origins(env.ALLOWED_ORIGINS),
    trustProxy: trustProxy(env.TRUST_PROXY),
    rateLimit: Object.freeze({
      windowMs: int(env, 'RATE_LIMIT_WINDOW_MS', 60_000, { min: 1000, max: 86_400_000 }),
      max: int(env, 'RATE_LIMIT_MAX_REQUESTS', 20, { min: 1, max: 10_000 }),
    }),
    groq: Object.freeze({
      apiKey: apiKey || null,
      model: model || null,
      guardModel: guardModel || model || null, // classifier and reviewer; defaults to GROQ_MODEL
      // Hindi and Gujarati translations; defaults to the guard model
      translateModel: translateModel || guardModel || model || null,
      // speech to text for the microphone button (POST /api/transcribe)
      transcribeModel: transcribeModel || 'whisper-large-v3-turbo',
      // speech to text when the person says they speak Hindi or Gujarati
      transcribeHiGuModel: transcribeHiGuModel || 'whisper-large-v3',
      // reads photos of bills and Carbon Chain results (POST /api/read-file)
      visionModel: visionModel || 'qwen/qwen3.8-27b',
      timeoutMs: int(env, 'GROQ_TIMEOUT_MS', 12_000, { min: 1000, max: 60_000 }),
      baseUrl: 'https://api.groq.com/openai/v1',
    }),
    logLevel: (env.LOG_LEVEL ?? '').trim() || 'info',
  });
}

/** Problems that stop the chat endpoint from working (the server still starts). */
export function configProblems(config) {
  const problems = [];
  if (!config.groq.apiKey) problems.push('GROQ_API_KEY is not set');
  if (!config.groq.model) problems.push('GROQ_MODEL is not set');
  return problems;
}
