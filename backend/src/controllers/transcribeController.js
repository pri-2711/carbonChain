// POST /api/transcribe: turns the validated recording into text with the
// transcriber and answers { text }. Neither the audio nor the text is logged:
// the request line carries their sizes, the language asked for, the model and
// the script the words came back in (en, hi or gu) only. Provider failures
// become 503 in the error handler.

import { ProviderError } from '../utils/errors.js';
import { detectLanguage } from '../services/languageService.js';
import { cleanTranscript } from '../services/transcriptionService.js';

export function createTranscribeController({ transcriber, isConfigured }) {
  return async function transcribe(req, res, next) {
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });
    try {
      if (!isConfigured()) {
        req.trace.stage = 'config';
        throw new ProviderError('not_configured');
      }
      req.trace.stage = 'transcribe';
      const { text, model } = await transcriber.transcribe({ ...req.audio, signal: abort.signal });
      const clean = cleanTranscript(text);
      if (model) req.trace.speechModel = model;
      req.trace.transcriptChars = clean.length;
      if (clean) req.trace.heard = detectLanguage(clean);
      req.trace.outcome = clean ? 'text' : 'empty';
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ text: clean });
    } catch (err) {
      req.trace.outcome = 'error';
      next(err);
    }
  };
}
