// Gives every request an id and logs one line when it finishes: method, path,
// status, duration and pipeline fields. Never message text or headers.

import { randomUUID } from 'node:crypto';

export function createRequestContext(logger) {
  return function requestContext(req, res, next) {
    req.id = randomUUID();
    req.trace = {};
    res.set('X-Request-Id', req.id);
    const start = process.hrtime.bigint();
    const path = req.originalUrl.split('?')[0].slice(0, 100);
    res.on('finish', () => {
      logger.info('request', {
        requestId: req.id,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: Number((process.hrtime.bigint() - start) / 1_000_000n),
        ...req.trace,
      });
    });
    next();
  };
}
