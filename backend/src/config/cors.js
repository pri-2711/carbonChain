// CORS for browser clients (the web app and the Expo web preview).
//
// CORS is not authentication: it only tells browsers which web pages may read
// responses. Native apps and scripts ignore it. Requests without an Origin
// header (native apps, curl, server-to-server) are allowed through to the
// normal validation and rate limits; requests from an Origin that is not on
// the list are rejected with 403.

import cors from 'cors';
import { publicError } from '../utils/errors.js';

export function createCors(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  const corsMiddleware = cors({
    origin: (origin, cb) => cb(null, Boolean(origin) && allowed.has(origin)),
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept'],
    credentials: false,
    maxAge: 600,
    optionsSuccessStatus: 204,
  });
  return function corsGuard(req, res, next) {
    const origin = req.headers.origin;
    if (origin && !allowed.has(origin)) return next(publicError('origin', 403));
    return corsMiddleware(req, res, next);
  };
}
