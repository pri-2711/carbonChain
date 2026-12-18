// Error responses: always { error: { code, message } }, with fixed messages.
// No stack traces, file paths, provider messages, prompts or keys.

import { AppError, ConfigError, ProviderError, publicError } from '../utils/errors.js';

export function notFound(_req, _res, next) {
  next(publicError('notFound', 404));
}

export function methodNotAllowed(allow) {
  return (_req, _res, next) => next(publicError('method', 405, { headers: { Allow: allow } }));
}

function toAppError(err) {
  if (err instanceof AppError) return err;
  if (err instanceof ProviderError || err instanceof ConfigError) {
    const headers = err.retryAfterSeconds ? { 'Retry-After': String(Math.min(err.retryAfterSeconds, 300)) } : undefined;
    return publicError('unavailable', 503, { cause: err, headers });
  }
  // body-parser errors
  if (err?.type === 'entity.too.large') return publicError('tooLarge', 413, { cause: err });
  if (err?.type === 'entity.parse.failed') return publicError('invalidJson', 400, { cause: err });
  if (err?.type === 'encoding.unsupported' || err?.type === 'charset.unsupported') return publicError('mediaType', 415, { cause: err });
  if (err?.type === 'request.aborted') return publicError('invalidRequest', 400, { cause: err });
  return publicError('internal', 500, { cause: err });
}

export function createErrorHandler(logger) {
  return function errorHandler(err, req, res, _next) {
    const appErr = toAppError(err);
    const cause = appErr.cause ?? err;
    const fields = {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl.split('?')[0].slice(0, 100),
      status: appErr.status,
      code: appErr.code,
    };
    if (cause instanceof ProviderError) {
      Object.assign(fields, { providerKind: cause.kind, providerStatus: cause.status, providerCode: cause.providerCode });
    }
    if (appErr.status >= 500) {
      logger.error('request_failed', { ...fields, error: cause, ...(appErr.status === 500 ? { stack: cause?.stack?.split('\n').slice(0, 6) } : {}) });
    } else {
      logger.info('request_rejected', fields);
    }
    if (res.headersSent) return res.end();
    if (appErr.headers) res.set(appErr.headers);
    const body = { error: { code: appErr.code, message: appErr.publicMessage } };
    if (appErr.details) body.error.details = appErr.details;
    return res.status(appErr.status).json(body);
  };
}
