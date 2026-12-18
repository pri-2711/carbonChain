// Checks the Groq configuration in backend/.env without printing any secret:
//   1. GROQ_API_KEY and GROQ_MODEL are set
//   2. the key is accepted (GET /models)
//   3. GROQ_MODEL (and GROQ_GUARD_MODEL) are chat models this account can use
//   4. the speech-to-text models (GROQ_TRANSCRIBE_MODEL, by default
//      whisper-large-v3-turbo, and GROQ_TRANSCRIBE_HI_GU_MODEL, by default
//      whisper-large-v3, for Hindi and Gujarati) are available, for the
//      app's microphone button
//   5. the vision model (GROQ_VISION_MODEL, by default qwen/qwen3.8-27b) is
//      available, for the app's file button
//   6. the translation model (GROQ_TRANSLATE_MODEL, by default the guard
//      model) is available, for Hindi and Gujarati
//
//   npm run check:groq

import { fileURLToPath } from 'node:url';
import { configProblems, loadEnvFile, readConfig } from '../src/config/env.js';

loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
const config = readConfig();
const problems = configProblems(config);
if (problems.length) {
  console.error(`Not ready: ${problems.join('; ')}. Fill in backend/.env (see .env.example).`);
  process.exit(1);
}

const res = await fetch(`${config.groq.baseUrl}/models`, {
  headers: { Authorization: `Bearer ${config.groq.apiKey}` },
  signal: AbortSignal.timeout(config.groq.timeoutMs),
}).catch((err) => {
  console.error(`Could not reach Groq (${err.name}). Check the internet connection.`);
  process.exit(1);
});
if (res.status === 401 || res.status === 403) {
  console.error('Groq rejected the API key (HTTP %d). Create a new key at https://console.groq.com/keys.', res.status);
  process.exit(1);
}
if (!res.ok) {
  console.error(`Groq answered HTTP ${res.status}. Try again later.`);
  process.exit(1);
}
const { data = [] } = await res.json();
const chat = data.filter((m) => m.active !== false && !/whisper|tts|orpheus|guard/i.test(m.id)).map((m) => m.id).sort();
console.log(`API key accepted. Chat models available to this account:\n  ${chat.join('\n  ')}`);

let ok = true;
for (const [name, id] of [
  ['GROQ_MODEL', config.groq.model],
  ['GROQ_GUARD_MODEL', config.groq.guardModel],
  ['GROQ_TRANSCRIBE_MODEL', config.groq.transcribeModel],
  ['GROQ_TRANSCRIBE_HI_GU_MODEL', config.groq.transcribeHiGuModel],
  ['GROQ_VISION_MODEL', config.groq.visionModel],
  ['GROQ_TRANSLATE_MODEL', config.groq.translateModel],
]) {
  const found = data.some((m) => m.id === id && m.active !== false);
  console.log(`${found ? 'OK     ' : 'MISSING'} ${name}=${id}`);
  ok &&= found;
}
process.exit(ok ? 0 : 1);
