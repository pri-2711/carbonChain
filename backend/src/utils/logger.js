// Structured JSON logger with secret redaction.
//
// Logs never contain message text, model output, prompts, API keys or
// Authorization headers. Every string that is logged goes through redact().

const SECRET_PATTERNS = [
  /gsk_[A-Za-z0-9]{8,}/g, // Groq keys
  /\b(sk|pk|rk)-[A-Za-z0-9_-]{12,}/g, // other provider-style keys
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
];
const SECRET_FIELD = /(authorization|api[-_]?key|secret|token|password|cookie)/i;

export function createRedactor(secrets = []) {
  const literal = secrets.filter((s) => typeof s === 'string' && s.length >= 8);
  return function redact(value) {
    if (typeof value !== 'string') return value;
    let out = value;
    for (const s of literal) out = out.split(s).join('[REDACTED]');
    for (const p of SECRET_PATTERNS) out = out.replace(p, '[REDACTED]');
    return out;
  };
}

function scrub(value, redact, depth = 0) {
  if (depth > 4) return '[depth]';
  if (typeof value === 'string') return redact(value);
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => scrub(v, redact, depth + 1));
  if (value && typeof value === 'object') {
    if (value instanceof Error) {
      return { name: value.name, message: redact(value.message), ...(value.kind ? { kind: value.kind } : {}) };
    }
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SECRET_FIELD.test(k) ? '[REDACTED]' : scrub(v, redact, depth + 1);
    }
    return out;
  }
  return value;
}

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

/**
 * @param {object} [options]
 * @param {string} [options.level] debug | info | warn | error | silent
 * @param {string[]} [options.secrets] literal values to redact (the API key)
 * @param {(line: string, level: string) => void} [options.write]
 */
export function createLogger({ level = 'info', secrets = [], write } = {}) {
  const redact = createRedactor(secrets);
  const min = LEVELS[level] ?? LEVELS.info;
  const sink =
    write ??
    ((line, lvl) => {
      (lvl === 'error' || lvl === 'warn' ? process.stderr : process.stdout).write(`${line}\n`);
    });
  const log = (lvl) => (event, fields = {}) => {
    if (LEVELS[lvl] < min) return;
    const entry = { time: new Date().toISOString(), level: lvl, event, ...scrub(fields, redact) };
    sink(JSON.stringify(entry), lvl);
  };
  return { debug: log('debug'), info: log('info'), warn: log('warn'), error: log('error'), redact };
}
