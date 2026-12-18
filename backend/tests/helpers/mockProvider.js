// A scriptable stand-in for the model provider. It recognises which stage is
// calling from the system prompt, records every call, and never touches the
// network.

import { ProviderError } from '../../src/utils/errors.js';

export function stageOf(messages) {
  const system = messages[0]?.content ?? '';
  if (system.includes('strict request classifier')) return 'classify';
  if (system.includes('You review a draft reply')) return 'review';
  if (system.includes('You translate messages written in Hindi or Gujarati')) return 'translate_in';
  if (system.includes('You translate a reply from Carbon Chain AI')) return 'translate_out';
  return 'generate';
}

/** The texts a translate_in call was given (a JSON array in its user message). */
export function textsToTranslate(messages) {
  const content = messages[1]?.content ?? '';
  return JSON.parse(content.slice(content.indexOf('['), content.lastIndexOf(']') + 1));
}

/** The English reply a translate_out call was given. */
export function replyToTranslate(messages) {
  const content = messages[1]?.content ?? '';
  return content.slice(content.indexOf('<reply>\n') + 8, content.lastIndexOf('\n</reply>'));
}

/**
 * A stand-in translation: the letters of every English word become Gujarati
 * (or Hindi) ones; numbers, formulas such as CO2e, and the layout stay.
 */
export function fakeTranslation(english, language = 'gu') {
  const letter = language === 'hi' ? 'क' : 'ક';
  return english.replace(/[A-Za-z0-9]+/g, (w) => (/\d/.test(w) ? w : w.replace(/[A-Za-z]/g, letter)));
}

/**
 * @param {object} script
 * @param {(msgs) => any} [script.classify]  returns { label, confidence } object, a string, or throws
 * @param {(msgs) => any} [script.generate]  returns a string
 * @param {(msgs) => any} [script.review]    returns { verdict, reasons } object or string
 */
export function createMockProvider(script = {}) {
  const calls = [];
  const defaults = {
    classify: () => ({ label: 'in_scope', confidence: 0.95 }),
    generate: () => 'Carbon Chain uses 2.98 kg CO2e per kg of LPG.',
    review: () => ({ verdict: 'pass', reasons: [] }),
    translate_in: (msgs) => ({ translations: textsToTranslate(msgs) }),
    translate_out: (msgs) => ({ translation: fakeTranslation(replyToTranslate(msgs), msgs[0].content.includes('into Hindi') ? 'hi' : 'gu') }),
  };
  return {
    name: 'mock',
    model: 'mock-model',
    calls,
    stages: () => calls.map((c) => c.stage),
    async complete(options) {
      const stage = stageOf(options.messages);
      calls.push({ stage, ...options });
      const fn = script[stage] ?? defaults[stage];
      const out = await fn(options.messages, options);
      if (out && typeof out === 'object' && 'finishReason' in out) return out;
      return { content: typeof out === 'string' ? out : JSON.stringify(out), finishReason: 'stop' };
    },
  };
}

export const providerError = (kind, extra) => () => {
  throw new ProviderError(kind, extra);
};
