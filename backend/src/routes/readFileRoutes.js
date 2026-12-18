// /api/read-file routes, in the same order as /api/chat: rate limit by IP
// first, then the JSON body parser with its own size limit, strict validation
// of the picture or PDF, and only then the vision model.

import express, { Router } from 'express';
import { createReadFileController } from '../controllers/readFileController.js';
import { methodNotAllowed } from '../middleware/errorHandler.js';
import { createIpRateLimiter } from '../middleware/rateLimiter.js';
import { requireJson, validateReadFileRequest } from '../middleware/requestValidator.js';
import { LIMITS } from '../utils/constants.js';

export function createReadFileRoutes({ rateLimit, reader, isConfigured }) {
  const router = Router();
  router.post(
    '/',
    createIpRateLimiter(rateLimit),
    requireJson,
    express.json({ limit: LIMITS.readFileBodyBytes, strict: true, type: 'application/json' }),
    validateReadFileRequest,
    createReadFileController({ reader, isConfigured }),
  );
  router.all('/', methodNotAllowed('POST'));
  return router;
}
