// Speech to text for the app's microphone button (POST /api/transcribe):
// Groq's OpenAI-compatible audio transcriptions API (Whisper).
//
// The app says which language the person spoke when they chose it: English,
// Hindi or Gujarati. Whisper's own guess often takes Gujarati for Hindi and
// writes it in Devanagari, so with a language given it is told, and Hindi and
// Gujarati go to the larger whisper-large-v3 model (fewer word errors than
// the turbo model, at the same free-plan rate limit). With no language, the
// model detects it, as before.
//
// The recording is checked here before it is sent anywhere: its first bytes
// must match the audio type the app declared. It is passed to Groq in memory
// only, never written to disk or logged, and neither is the text that comes
// back. The text then goes to the user's message box, where they can read and
// change it; it reaches Carbon Chain AI only if they send it, through
// POST /api/chat and all of its checks.

import { LIMITS } from '../utils/constants.js';
import { ProviderError } from '../utils/errors.js';
import { kindForStatus, retryAfter } from './groqService.js';

const ascii = (buf, start, text) => buf.length >= start + text.length && buf.toString('latin1', start, start + text.length) === text;

/** The languages the app can name (ISO-639-1, as Groq's `language` field takes them). */
export const SPEECH_LANGUAGES = Object.freeze(['en', 'hi', 'gu']);

/** The audio types accepted, by the MIME type the app sends, and how to recognise each. */
export const AUDIO_TYPES = Object.freeze({
  // MPEG-4 audio: what iOS and Android record (.m4a); Safari on the web
  'audio/mp4': { ext: 'm4a', test: (b) => ascii(b, 4, 'ftyp') },
  'audio/m4a': { ext: 'm4a', test: (b) => ascii(b, 4, 'ftyp') },
  'audio/x-m4a': { ext: 'm4a', test: (b) => ascii(b, 4, 'ftyp') },
  // what Chrome and Firefox record
  'audio/webm': { ext: 'webm', test: (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  'audio/wav': { ext: 'wav', test: (b) => ascii(b, 0, 'RIFF') && ascii(b, 8, 'WAVE') },
  'audio/mpeg': { ext: 'mp3', test: (b) => ascii(b, 0, 'ID3') || (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
});

/** The audio type, if the bytes really are that type; otherwise null. */
export function recognizeAudio(buffer, mimeType) {
  const type = AUDIO_TYPES[mimeType];
  return type && type.test(buffer) ? { mimeType, ext: type.ext } : null;
}

/**
 * The text as it goes back to the app: one line, single spaces, at most
 * LIMITS.transcriptChars characters (a chat message), cut at a word.
 */
export function cleanTranscript(text) {
  if (typeof text !== 'string') return '';
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= LIMITS.transcriptChars) return line;
  const cut = line.slice(0, LIMITS.transcriptChars);
  const space = cut.lastIndexOf(' ');
  return (space > LIMITS.transcriptChars * 0.8 ? cut.slice(0, space) : cut).trim();
}

/**
 * Transcriber interface: transcribe({ audio: Buffer, mimeType, ext, language?, signal })
 * → Promise<{ text, model }>. `language` is one of SPEECH_LANGUAGES or
 * undefined (the model detects it). It throws ProviderError for every failure;
 * nothing Groq says reaches a client. `hiGuModel` hears Hindi and Gujarati;
 * without it, `model` hears every language.
 */
export function createGroqTranscriber({ apiKey, model, hiGuModel, timeoutMs, baseUrl, fetchImpl = globalThis.fetch }) {
  if (!apiKey || !model) {
    return {
      name: 'groq',
      model: null,
      async transcribe() {
        throw new ProviderError('not_configured');
      },
    };
  }
  const url = `${baseUrl.replace(/\/+$/, '')}/audio/transcriptions`;

  async function transcribe({ audio, mimeType, ext, language, signal }) {
    const timeout = AbortSignal.timeout(Math.max(timeoutMs, 20_000));
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const spoken = SPEECH_LANGUAGES.includes(language) ? language : null;
    const useModel = (spoken === 'hi' || spoken === 'gu') && hiGuModel ? hiGuModel : model;
    const form = new FormData();
    form.append('file', new Blob([audio], { type: mimeType }), `speech.${ext}`);
    form.append('model', useModel);
    if (spoken) form.append('language', spoken);
    form.append('response_format', 'json');
    form.append('temperature', '0');

    let res;
    try {
      res = await fetchImpl(url, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }, body: form, signal: combined });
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
      throw new ProviderError(res.ok ? 'bad_response' : kindForStatus(res.status), { status: res.status });
    }
    if (!res.ok) {
      const providerCode = typeof payload?.error?.code === 'string' ? payload.error.code.slice(0, 60) : undefined;
      throw new ProviderError(kindForStatus(res.status, providerCode), { status: res.status, providerCode, retryAfterSeconds: retryAfter(res) });
    }
    if (typeof payload?.text !== 'string') throw new ProviderError('bad_response', { status: res.status });
    return { text: payload.text, model: useModel };
  }

  return { name: 'groq', model, hiGuModel: hiGuModel ?? null, transcribe };
}
