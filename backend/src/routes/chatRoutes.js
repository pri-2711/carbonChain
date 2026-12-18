// /api/chat routes. Order matters: rate limit by IP first (cheap), then the
// body parser with a size limit, strict validation, the per-conversation
// limit, and only then the model pipeline.

import express, { Router } from 'express';
import { createChatController } from '../controllers/chatController.js';
import { methodNotAllowed } from '../middleware/errorHandler.js';
import { createConversationRateLimiter, createIpRateLimiter } from '../middleware/rateLimiter.js';
import { requireJson, validateChatRequest } from '../middleware/requestValidator.js';
import { LIMITS } from '../utils/constants.js';

export function createChatRoutes({ rateLimit, chatService, isConfigured }) {
  const router = Router();
  router.post(
    '/',
    createIpRateLimiter(rateLimit),
    requireJson,
    express.json({ limit: LIMITS.bodyBytes, strict: true, type: 'application/json' }),
    validateChatRequest,
    createConversationRateLimiter(rateLimit),
    createChatController({ chatService, isConfigured }),
  );
  router.all('/', methodNotAllowed('POST'));
  return router;
}
