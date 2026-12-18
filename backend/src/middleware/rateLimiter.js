// Rate limits (API_CONTRACT.md: per IP and per conversationId), answered with
// 429 and Retry-After. The store is in memory, so limits are per process: run
// one instance, or give express-rate-limit a shared store (Redis) when
// running several.

import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { publicError } from '../utils/errors.js';

function handler(req, res, next, options) {
  const resetTime = req.rateLimit?.resetTime;
  const seconds = resetTime ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000)) : Math.ceil(options.windowMs / 1000);
  next(publicError('rateLimited', 429, { headers: { 'Retry-After': String(seconds) } }));
}

export function createIpRateLimiter({ windowMs, max }) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => `ip:${ipKeyGenerator(req.ip ?? 'unknown')}`,
    handler,
  });
}

/** Runs after validation, so conversationId is known to be a short safe string. */
export function createConversationRateLimiter({ windowMs, max }) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: false,
    legacyHeaders: false,
    skip: (req) => !req.chat?.conversationId,
    keyGenerator: (req) => `conv:${req.chat.conversationId}`,
    handler,
  });
}
