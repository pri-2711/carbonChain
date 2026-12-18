// Error types. Each carries a public code and message that are safe to send to
// a client; internal details stay in `cause` and are only ever logged.

export class AppError extends Error {
  constructor(status, code, publicMessage, { cause, headers, details } = {}) {
    super(publicMessage, { cause });
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.publicMessage = publicMessage;
    this.headers = headers;
    this.details = details;
  }
}

/** Failure talking to the model provider. `kind` is one of PROVIDER_ERROR_KINDS. */
export class ProviderError extends Error {
  constructor(kind, { status, providerCode, retryAfterSeconds, cause } = {}) {
    super(`Model provider error: ${kind}`, { cause });
    this.name = 'ProviderError';
    this.kind = kind;
    this.status = status;
    this.providerCode = providerCode;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const PROVIDER_ERROR_KINDS = Object.freeze([
  'not_configured',
  'auth',
  'config',
  'rate_limited',
  'timeout',
  'aborted',
  'network',
  'unavailable',
  'bad_request',
  'bad_response',
]);

/** Invalid configuration found at start-up. */
export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

export const PUBLIC_ERRORS = Object.freeze({
  invalidJson: ['invalid_json', 'The request body is not valid JSON.'],
  invalidRequest: ['invalid_request', 'The request does not match the Carbon Chain AI chat contract.'],
  unexpectedField: ['unexpected_field', 'The request contains a field that is not accepted.'],
  tooLarge: ['payload_too_large', 'The request is too large.'],
  mediaType: ['unsupported_media_type', 'Send the request as application/json.'],
  audioType: ['unsupported_audio', 'Send the recording as M4A, MP4, WebM, WAV or MP3 audio.'],
  fileType: ['unsupported_file', 'Send a photo or screenshot as JPEG, PNG or WebP, or a PDF.'],
  notFound: ['not_found', 'Not found.'],
  method: ['method_not_allowed', 'This method is not allowed here.'],
  origin: ['origin_not_allowed', 'This origin is not allowed.'],
  rateLimited: ['rate_limited', 'Too many requests. Please wait and try again.'],
  unavailable: ['service_unavailable', 'Carbon Chain AI is temporarily unavailable. Please try again.'],
  internal: ['internal_error', 'Something went wrong. Please try again.'],
});

export function publicError(key, status, extra) {
  const [code, message] = PUBLIC_ERRORS[key];
  return new AppError(status, code, message, extra);
}
