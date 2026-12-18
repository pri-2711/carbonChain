// /api/transcribe routes, in the same order as /api/chat: rate limit by IP
// first, then the JSON body parser with its own (larger) size limit, strict
// validation of the recording, and only then the speech-to-text model.

import express, { Router } from 'express';
import { createTranscribeController } from '../controllers/transcribeController.js';
import { methodNotAllowed } from '../middleware/errorHandler.js';
import { createIpRateLimiter } from '../middleware/rateLimiter.js';
import { requireJson, validateTranscribeRequest } from '../middleware/requestValidator.js';
import { LIMITS } from '../utils/constants.js';

export function createTranscribeRoutes({ rateLimit, transcriber, isConfigured }) {
  const router = Router();
  router.post(
    '/',
    createIpRateLimiter(rateLimit),
    requireJson,
    express.json({ limit: LIMITS.transcribeBodyBytes, strict: true, type: 'application/json' }),
    validateTranscribeRequest,
    createTranscribeController({ transcriber, isConfigured }),
  );
  router.all('/', methodNotAllowed('POST'));
  return router;
}
