// Request validation for POST /api/chat (GUARDRAILS.md step 1).
// Strict: only the fields in docs/chatbot/API_CONTRACT.md are accepted.
// Anything else (system, model, temperature, instructions, tools, ...) is a
// 400, never passed on. Roles other than user/assistant are a 400.

import { z } from 'zod';
import { LIMITS } from '../utils/constants.js';
import { AUDIO_TYPES, recognizeAudio, SPEECH_LANGUAGES } from '../services/transcriptionService.js';
import { IMAGE_TYPES, PDF_TYPE, recognizeFile } from '../services/fileReaderService.js';
import { AppError, PUBLIC_ERRORS, publicError } from '../utils/errors.js';

const Turn = z.strictObject({
  role: z.enum(['user', 'assistant']),
  content: z.string().max(LIMITS.historyContentChars),
});

const Client = z.strictObject({
  app: z.string().max(64).optional(),
  platform: z.string().max(32).optional(),
  version: z.string().max(32).nullable().optional(),
});

// Saved calculations from the mobile app (API_CONTRACT.md): numbers, fixed
// keys, a status from a fixed list and a local date-time. No free text, so
// nothing in them can carry instructions to a model.
const amount = z.number().finite().min(0).max(1e9);
const signed = z.number().finite().min(-1e9).max(1e9);
const count = z.number().int().min(0).max(1e9);
const ENTRY_KEYS = ['kwh', 'panels', 'wp', 'kwp', 'lpg', 'png', 'wood', 'petrol', 'diesel', 'cng', 'trees', 'height', 'dbh'];
const SOURCE_KEYS = ['kwh', 'lpg', 'png', 'wood', 'petrol', 'diesel', 'cng'];
export const SAVED_AT = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;

const Calculation = z.strictObject({
  number: z.number().int().min(1).max(1_000_000),
  savedAt: z.string().max(40).regex(SAVED_AT),
  entries: z.strictObject(Object.fromEntries(ENTRY_KEYS.map((k) => [k, amount.optional()]))),
  result: z.strictObject({
    status: z.enum(['debit', 'net-negative', 'net-zero', 'zero-reported', 'no-consumption', 'none']),
    gross: amount,
    emissions: z.strictObject(Object.fromEntries(SOURCE_KEYS.map((k) => [k, amount.optional()]))),
    solarCapacityKwp: amount,
    sequestration: z.strictObject({ solar: amount, trees: amount, total: amount }),
    net: signed.nullable(),
    options: z
      .strictObject({
        solarOnly: z.strictObject({ requiredKwp: amount, panels: count.nullable(), panelWp: amount.nullable(), offset: amount }),
        treesOnly: z.strictObject({ trees: count, sequestration: amount }),
        combined: z.strictObject({
          solarKwp: amount,
          panels: count.nullable(),
          solarOffset: amount,
          trees: count,
          treeSequestration: amount,
          offset: amount,
        }),
      })
      .nullable(),
  }),
});

export const ChatRequest = z.strictObject({
  message: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(1).max(LIMITS.messageChars)),
  history: z.array(Turn).max(LIMITS.historyItems).optional().default([]),
  conversationId: z
    .string()
    .min(1)
    .max(LIMITS.conversationIdChars)
    .regex(/^[A-Za-z0-9_.:-]+$/)
    .optional(),
  client: Client.optional(),
  calculations: z
    .array(Calculation)
    .max(LIMITS.calculations)
    .refine((list) => new Set(list.map((c) => c.number)).size === list.length, { message: 'calculation numbers must be unique' })
    .optional(),
});

/** Field paths with problems, without the values. */
function describe(issues) {
  return issues.slice(0, 10).map((i) => ({
    field: i.path.length ? i.path.join('.') : '(body)',
    problem: i.code === 'unrecognized_keys' ? `unexpected field(s): ${i.keys.slice(0, 5).join(', ')}` : i.code,
  }));
}

export function requireJson(req, _res, next) {
  if (!req.is('application/json')) return next(publicError('mediaType', 415));
  return next();
}

export function validateChatRequest(req, _res, next) {
  const result = ChatRequest.safeParse(req.body);
  if (!result.success) {
    const unexpected = result.error.issues.some((i) => i.code === 'unrecognized_keys');
    const [code, message] = unexpected ? PUBLIC_ERRORS.unexpectedField : PUBLIC_ERRORS.invalidRequest;
    return next(new AppError(400, code, message, { details: describe(result.error.issues) }));
  }
  req.chat = result.data;
  return next();
}

// POST /api/transcribe (API_CONTRACT.md): a recording as base64, its audio
// type and, when the person chose it, the language spoken ('en', 'hi' or
// 'gu'); nothing else (no model or prompt). The bytes must really be that type
// of audio, and at most LIMITS.audioBytes.

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export const TranscribeRequest = z.strictObject({
  audio: z.string().min(8),
  mimeType: z.enum(Object.keys(AUDIO_TYPES)),
  language: z.enum(SPEECH_LANGUAGES).optional(),
  client: Client.optional(),
});

export function validateTranscribeRequest(req, _res, next) {
  const result = TranscribeRequest.safeParse(req.body);
  if (!result.success) {
    const unexpected = result.error.issues.some((i) => i.code === 'unrecognized_keys');
    const [code, message] = unexpected ? PUBLIC_ERRORS.unexpectedField : PUBLIC_ERRORS.invalidRequest;
    return next(new AppError(400, code, message, { details: describe(result.error.issues) }));
  }
  const { audio, mimeType, language } = result.data;
  if (audio.length > Math.ceil(LIMITS.audioBytes / 3) * 4) return next(publicError('tooLarge', 413));
  if (audio.length % 4 !== 0 || !BASE64.test(audio)) {
    return next(new AppError(400, ...PUBLIC_ERRORS.invalidRequest, { details: [{ field: 'audio', problem: 'not base64' }] }));
  }
  const buffer = Buffer.from(audio, 'base64');
  const kind = recognizeAudio(buffer, mimeType);
  if (!kind) return next(publicError('audioType', 415));
  req.audio = { audio: buffer, ...kind, language };
  req.trace.audioBytes = buffer.length;
  req.trace.audioType = kind.ext;
  req.trace.language = language ?? 'auto';
  return next();
}

// POST /api/read-file (API_CONTRACT.md): one photo, screenshot or PDF as base64
// and its type; nothing else. The bytes must really be that type of file, and
// at most LIMITS.fileBytes.

export const ReadFileRequest = z.strictObject({
  file: z.string().min(8),
  mimeType: z.string().max(60),
  client: Client.optional(),
});

export function validateReadFileRequest(req, _res, next) {
  const result = ReadFileRequest.safeParse(req.body);
  if (!result.success) {
    const unexpected = result.error.issues.some((i) => i.code === 'unrecognized_keys');
    const [code, message] = unexpected ? PUBLIC_ERRORS.unexpectedField : PUBLIC_ERRORS.invalidRequest;
    return next(new AppError(400, code, message, { details: describe(result.error.issues) }));
  }
  const { file, mimeType } = result.data;
  if (!(mimeType in IMAGE_TYPES) && mimeType !== PDF_TYPE) return next(publicError('fileType', 415));
  if (file.length > Math.ceil(LIMITS.fileBytes / 3) * 4) return next(publicError('tooLarge', 413));
  if (file.length % 4 !== 0 || !BASE64.test(file)) {
    return next(new AppError(400, ...PUBLIC_ERRORS.invalidRequest, { details: [{ field: 'file', problem: 'not base64' }] }));
  }
  const buffer = Buffer.from(file, 'base64');
  const kind = recognizeFile(buffer, mimeType);
  if (!kind) return next(publicError('fileType', 415));
  req.file = { base64: file, mimeType };
  req.trace.fileBytes = buffer.length;
  req.trace.fileType = kind.ext;
  return next();
}
