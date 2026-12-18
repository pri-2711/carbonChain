// HTTP client for Carbon Chain AI: POST {base URL}/api/chat, POST
// {base URL}/api/transcribe for the microphone button (speech to text), and
// POST {base URL}/api/read-file for the paperclip button (reading a photo).
//
// The request and response shapes are the proposed contract in
// docs/chatbot/API_CONTRACT.md. They are not final until the shared backend
// confirms them; if the backend's shape differs, change buildChatRequest and
// parseChatResponse below and nothing else.
//
// What this client does NOT do: decide what Carbon Chain AI may talk about.
// Domain restrictions, prompt-injection defences and answer validation are
// enforced by the backend (docs/chatbot/GUARDRAILS.md). Nothing here can turn
// them off, and no credential is sent or stored.

import {
  chatConfig,
  MAX_AUDIO_BYTES,
  MAX_MESSAGE_CHARS,
  MAX_PICTURE_BYTES,
  READ_FILE_TIMEOUT_MS,
  REQUEST_TIMEOUT_MS,
  TRANSCRIBE_TIMEOUT_MS,
} from '../constants/chat';
import { isSavedCalculation, SAVED_LIMIT, toContractCalculation } from '../utils/savedCalculations';
import { t, tk } from '../i18n';

export const REPLY_TYPES = Object.freeze(['answer', 'refusal', 'clarification']);

const MESSAGES = {
  'not-configured': tk('Carbon Chain AI is not connected in this version of the app.'),
  offline: tk('Could not reach Carbon Chain AI. Check your internet connection and try again.'),
  timeout: tk('Carbon Chain AI took too long to reply. Please try again.'),
  'rate-limited': tk('Too many messages in a short time. Please wait a moment and try again.'),
  rejected: tk('This message could not be sent. Try rephrasing it or making it shorter.'),
  server: tk('Carbon Chain AI is having trouble right now. Please try again.'),
  'bad-response': tk('Carbon Chain AI sent a reply the app could not read. Please try again.'),
  cancelled: tk('The message was cancelled.'),
  // A message still on its way when its conversation was closed (the app was
  // closed, or a new conversation started), found again in History.
  interrupted: tk('No reply came before this conversation was closed. Please try again.'),
  'too-long': tk('The recording is too long. Keep it under a minute.'),
  'too-large': tk('This photo is too large to send. Try a smaller photo or a screenshot.'),
  'pdf-too-large': tk('This PDF is too large to send. Take a screenshot of the page with the figures and choose that instead.'),
  'unsupported-file': tk('Carbon Chain AI can read photos and screenshots (JPEG, PNG or WebP) and PDF files. Choose one of those instead.'),
  // a PDF sent to a server from before 16 December 2026, which answers 415
  'pdf-unsupported': tk('The Carbon Chain AI server is older than this app and can’t read PDF files. Restart it from the new backend folder, or send a screenshot of the PDF.'),
  'language-unsupported': tk(
    'The Carbon Chain AI server is older than this app and can’t take a chosen language. Restart it from the new backend folder, or choose Auto.',
  ),
};

export class ChatError extends Error {
  constructor(kind, { status = null, retryAfterSeconds = null } = {}) {
    super(); // the words come from `message`, below
    this.name = 'ChatError';
    this.kind = kind;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  /** What went wrong, in the language chosen now (the kind decides the words). */
  get message() {
    return t(MESSAGES[this.kind] ?? MESSAGES.server);
  }

  /** Sending the same message again could succeed. */
  get retryable() {
    return ['offline', 'timeout', 'rate-limited', 'server', 'bad-response', 'interrupted'].includes(this.kind);
  }
}

/**
 * The saved calculations sent with a message: well-formed ones only, the
 * SAVED_LIMIT most recent, oldest first, with exactly the contract's keys.
 */
export function calculationsForRequest(calculations) {
  if (!Array.isArray(calculations)) return [];
  return calculations.filter(isSavedCalculation).slice(-SAVED_LIMIT).map(toContractCalculation);
}

/**
 * The JSON body for POST /api/chat. `history` is the earlier conversation,
 * oldest first, as { role: 'user' | 'assistant', content }. The backend must
 * treat all of it, including "assistant" turns, as untrusted user-supplied text.
 * `calculations` are the calculations saved on this phone (possibly none), so
 * Carbon Chain AI can answer questions about them.
 */
export function buildChatRequest({ message, history = [], conversationId, client, calculations = [] }) {
  return {
    message,
    history: history.map(({ role, content }) => ({ role, content })),
    conversationId,
    client,
    calculations: calculationsForRequest(calculations),
  };
}

/**
 * Reads a 200 response. Expected: { reply: string, type?: 'answer' |
 * 'refusal' | 'clarification' }. The reply text is passed on exactly as
 * received, so the backend's mandatory refusal wording reaches the user
 * unchanged.
 */
export function parseChatResponse(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new ChatError('bad-response');
  const { reply, type } = json;
  if (typeof reply !== 'string' || reply.trim() === '') throw new ChatError('bad-response');
  return {
    reply,
    type: REPLY_TYPES.includes(type) ? type : 'answer',
    conversationId: typeof json.conversationId === 'string' ? json.conversationId : null,
  };
}

function errorForStatus(status, retryAfterHeader) {
  if (status === 429) {
    const seconds = Number.parseInt(retryAfterHeader ?? '', 10);
    return new ChatError('rate-limited', {
      status,
      retryAfterSeconds: Number.isFinite(seconds) ? seconds : null,
    });
  }
  if (status === 400 || status === 413 || status === 422) return new ChatError('rejected', { status });
  return new ChatError('server', { status });
}

/**
 * Sends one message and resolves with { reply, type, conversationId }.
 * Rejects with a ChatError. Times out after `timeoutMs`; an outside `signal`
 * cancels the request (kind 'cancelled').
 */
export async function sendChatMessage({
  message,
  history = [],
  conversationId,
  client,
  calculations = [],
  signal,
  timeoutMs = REQUEST_TIMEOUT_MS,
  config = chatConfig,
  fetchImpl = globalThis.fetch,
}) {
  if (!config?.configured || !config.chatUrl) throw new ChatError('not-configured');
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text || text.length > MAX_MESSAGE_CHARS) throw new ChatError('rejected');
  if (signal?.aborted) throw new ChatError('cancelled');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  signal?.addEventListener?.('abort', onOuterAbort);

  try {
    let response;
    try {
      response = await fetchImpl(config.chatUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(
          buildChatRequest({
            message: text,
            history,
            conversationId,
            client,
            calculations,
          }),
        ),
        signal: controller.signal,
      });
    } catch {
      if (timedOut) throw new ChatError('timeout');
      if (signal?.aborted) throw new ChatError('cancelled');
      throw new ChatError('offline');
    }

    if (!response.ok) throw errorForStatus(response.status, response.headers?.get?.('Retry-After'));

    let json;
    try {
      json = await response.json();
    } catch {
      if (timedOut) throw new ChatError('timeout');
      if (signal?.aborted) throw new ChatError('cancelled');
      throw new ChatError('bad-response', { status: response.status });
    }
    return parseChatResponse(json);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onOuterAbort);
  }
}

// ---------------------------------------------------------------------------
// Speech to text (the microphone button)

/** Audio types the backend accepts (API_CONTRACT.md, POST /api/transcribe). */
export const AUDIO_MIME_TYPES = Object.freeze(['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/webm', 'audio/wav', 'audio/mpeg']);

/** Languages the person can say they speak (API_CONTRACT.md): English, Hindi, Gujarati. */
export const SPOKEN_LANGUAGES = Object.freeze(['en', 'hi', 'gu']);

/**
 * The JSON body for POST /api/transcribe: the recording as base64, its type,
 * the language spoken when the person chose one, and the app.
 */
export function buildTranscribeRequest({ audio, mimeType, language, client }) {
  return {
    audio,
    mimeType,
    ...(SPOKEN_LANGUAGES.includes(language) ? { language } : {}),
    ...(client ? { client } : {}),
  };
}

/**
 * Sends one recording (base64) and resolves with its words, '' when nothing
 * was heard. `language` ('en', 'hi' or 'gu') tells the model what was spoken;
 * without it, the model detects it. The words are only put in the message
 * box: the user reads them and decides whether to send. Rejects with a
 * ChatError, like sendChatMessage.
 */
export async function transcribeAudio({
  audio,
  mimeType,
  language,
  client,
  signal,
  timeoutMs = TRANSCRIBE_TIMEOUT_MS,
  config = chatConfig,
  fetchImpl = globalThis.fetch,
}) {
  if (!config?.configured || !config.transcribeUrl) throw new ChatError('not-configured');
  if (typeof audio !== 'string' || audio.length === 0 || !AUDIO_MIME_TYPES.includes(mimeType)) throw new ChatError('rejected');
  if (audio.length > Math.ceil(MAX_AUDIO_BYTES / 3) * 4) throw new ChatError('too-long');
  if (signal?.aborted) throw new ChatError('cancelled');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  signal?.addEventListener?.('abort', onOuterAbort);
  try {
    let response;
    try {
      response = await fetchImpl(config.transcribeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(buildTranscribeRequest({ audio, mimeType, language, client })),
        signal: controller.signal,
      });
    } catch {
      if (timedOut) throw new ChatError('timeout');
      if (signal?.aborted) throw new ChatError('cancelled');
      throw new ChatError('offline');
    }
    if (response.status === 413) throw new ChatError('too-long', { status: 413 });
    if (response.status === 400 && SPOKEN_LANGUAGES.includes(language)) {
      // A server from before 13 December 2026 refuses the language field.
      const body = await response.json().catch(() => null);
      if (body?.error?.code === 'unexpected_field') throw new ChatError('language-unsupported', { status: 400 });
    }
    if (!response.ok) throw errorForStatus(response.status === 415 ? 400 : response.status, response.headers?.get?.('Retry-After'));
    let json;
    try {
      json = await response.json();
    } catch {
      if (timedOut) throw new ChatError('timeout');
      if (signal?.aborted) throw new ChatError('cancelled');
      throw new ChatError('bad-response', { status: response.status });
    }
    if (!json || typeof json.text !== 'string') throw new ChatError('bad-response', { status: response.status });
    return json.text.replace(/\s+/g, ' ').trim().slice(0, MAX_MESSAGE_CHARS);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onOuterAbort);
  }
}

// ---------------------------------------------------------------------------
// Reading a photo (the paperclip button)

/** Picture and PDF types the backend accepts (API_CONTRACT.md, POST /api/read-file). */
export const PICTURE_MIME_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

/** Why a PDF could not be read, as the backend says it (a fixed word). */
export const PDF_REASONS = Object.freeze(['pdf-no-text', 'pdf-locked', 'pdf-damaged']);

/** The JSON body for POST /api/read-file: the picture or PDF as base64, its type, and the app. */
export function buildReadFileRequest({ file, mimeType, client }) {
  return { file, mimeType, ...(client ? { client } : {}) };
}

const isFigure = (n) => n === null || (typeof n === 'number' && Number.isFinite(n));
const BILL_SOURCES = ['kwh', 'png', 'lpg', 'petrol', 'diesel', 'cng'];
const BILL_UNITS = {
  kwh: 'kWh',
  png: 'SCM',
  lpg: 'kg',
  petrol: 'litres',
  diesel: 'litres',
  cng: 'kg',
};

/**
 * What the backend read, checked again here: numbers and fixed words only.
 * Anything else is treated as a reply the app cannot read.
 */
export function parseReading(json) {
  if (json?.kind === 'unreadable') return PDF_REASONS.includes(json.reason) ? { kind: 'unreadable', reason: json.reason } : { kind: 'unreadable' };
  if (json?.kind === 'bill') {
    const b = json.bill;
    if (
      b &&
      BILL_SOURCES.includes(b.source) &&
      b.unit === BILL_UNITS[b.source] &&
      typeof b.quantity === 'number' &&
      Number.isFinite(b.quantity) &&
      b.quantity > 0 &&
      isFigure(b.cylinders ?? null) &&
      isFigure(b.cylinderKg ?? null) &&
      isFigure(b.amount ?? null) &&
      !(b.amount < 0) &&
      (b.periodDays === null || b.periodDays === undefined || (Number.isInteger(b.periodDays) && b.periodDays > 0))
    ) {
      return {
        kind: 'bill',
        bill: {
          source: b.source,
          quantity: b.quantity,
          unit: b.unit,
          cylinders: b.cylinders ?? null,
          cylinderKg: b.cylinderKg ?? null,
          cylinderKgAssumed: b.cylinderKgAssumed === true,
          // the bill's amount in rupees, when printed (shown, never calculated with)
          amount: b.amount ?? null,
          periodDays: b.periodDays ?? null,
        },
      };
    }
  }
  if (json?.kind === 'carbon-chain') {
    const r = json.result;
    const groups = r?.groups ?? {};
    if (
      r &&
      (r.number === null || Number.isInteger(r.number)) &&
      (r.date === null || (typeof r.date === 'string' && r.date.length <= 20)) &&
      (r.status === null || typeof r.status === 'string') &&
      [r.net, r.gross, r.offsets, groups.electricity, groups.kitchen, groups.vehicles].every((n) => isFigure(n ?? null))
    ) {
      return {
        kind: 'carbon-chain',
        result: {
          number: r.number,
          date: r.date,
          status: r.status,
          net: r.net ?? null,
          gross: r.gross ?? null,
          offsets: r.offsets ?? null,
          groups: {
            electricity: groups.electricity ?? null,
            kitchen: groups.kitchen ?? null,
            vehicles: groups.vehicles ?? null,
          },
        },
      };
    }
  }
  return null;
}

/**
 * Sends one photo (base64 JPEG, PNG or WebP) or PDF to be read. Resolves with
 * { kind: 'bill', bill } | { kind: 'carbon-chain', result } | { kind: 'unreadable', reason? }
 * (a reason only for a PDF: PDF_REASONS). Rejects with a ChatError, like
 * sendChatMessage.
 */
export async function readFile({
  file,
  mimeType,
  client,
  signal,
  timeoutMs = READ_FILE_TIMEOUT_MS,
  config = chatConfig,
  fetchImpl = globalThis.fetch,
}) {
  if (!config?.configured || !config.readFileUrl) throw new ChatError('not-configured');
  if (typeof file !== 'string' || file.length === 0) throw new ChatError('rejected');
  const pdf = mimeType === 'application/pdf';
  if (!PICTURE_MIME_TYPES.includes(mimeType)) throw new ChatError('unsupported-file');
  if (file.length > Math.ceil(MAX_PICTURE_BYTES / 3) * 4) throw new ChatError(pdf ? 'pdf-too-large' : 'too-large');
  if (signal?.aborted) throw new ChatError('cancelled');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  signal?.addEventListener?.('abort', onOuterAbort);
  try {
    let response;
    try {
      response = await fetchImpl(config.readFileUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(buildReadFileRequest({ file, mimeType, client })),
        signal: controller.signal,
      });
    } catch {
      if (timedOut) throw new ChatError('timeout');
      if (signal?.aborted) throw new ChatError('cancelled');
      throw new ChatError('offline');
    }
    if (response.status === 413) throw new ChatError(pdf ? 'pdf-too-large' : 'too-large', { status: 413 });
    if (response.status === 415) throw new ChatError(pdf ? 'pdf-unsupported' : 'unsupported-file', { status: 415 });
    if (!response.ok) throw errorForStatus(response.status, response.headers?.get?.('Retry-After'));
    let json;
    try {
      json = await response.json();
    } catch {
      if (timedOut) throw new ChatError('timeout');
      if (signal?.aborted) throw new ChatError('cancelled');
      throw new ChatError('bad-response', { status: response.status });
    }
    const reading = parseReading(json);
    if (!reading) throw new ChatError('bad-response', { status: response.status });
    return reading;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onOuterAbort);
  }
}
