// The chat pipeline (GUARDRAILS.md "Required pipeline"):
//
//   normalise → deterministic pre-checks → classifier → retrieval →
//   generation → output validation (rules + review) → reply
//
// Hindi and Gujarati (GUARDRAILS.md "Hindi and Gujarati"): a message written
// in them, and the most recent earlier user turns in them, are translated into
// English after the pre-checks; every step above then runs in English; the
// checked answer is translated back and the translation checked
// (services/languageService.js). Server-written replies use fixed translations.
//
// Every stage can stop the request. Stops give the exact refusal or a
// server-written clarification; provider failures throw ProviderError (503).
// An answer to an in-scope question that fails a fixable check (a number,
// period, wording rule, length or an unsure reviewer) is written again once,
// with the reasons; if it still fails, the user is asked to rephrase rather
// than shown the out-of-scope refusal. Security problems in an answer (leaks,
// followed injections, off-topic help) are refused at once.
// The answer model is never called unless the question is in scope: the
// classifier said in_scope, or it gave a non-attack label to a question the
// deterministic topic signals (security/scopeSignals.js) show is plainly about
// the allowed topics, such as a tree species question or a follow-up asking
// for a table.

import { buildGenerationMessages } from '../prompts/systemPrompt.js';
import { normalizeText, truncate } from '../security/inputSecurity.js';
import { toPlainText } from '../security/outputSecurity.js';
import { screenText } from '../security/promptInjectionGuard.js';
import { assessScope } from '../security/scopeSignals.js';
import {
  ANSWER_UNAVAILABLE_TEXT,
  ATTACK_LABELS,
  CLARIFICATION_TEXT,
  CLASSIFIER_MIN_CONFIDENCE,
  GENERATION_MAX_TOKENS,
  LIMITS,
  LOCALIZED_TEXTS,
  OUT_OF_SCOPE_SENTINEL,
  PIPELINE_DEADLINE_MS,
  REFUSAL_TEXT,
  REVISION_MIN_MS,
  SECURITY_PROBLEMS,
  TRANSLATED_CONTEXT_TURNS,
  TRANSLATION_EXTRA_MS,
  TRANSLATION_RETRY_MIN_MS,
} from '../utils/constants.js';
import { ProviderError } from '../utils/errors.js';
import { formatCalculations } from './calculationsContext.js';
import { buildContext } from './conversationService.js';
import { formatReference } from './knowledgeService.js';
import { checkTranslation, detectLanguage, requestedLanguage, translationNote } from './languageService.js';

// Server-written replies, in the reply language: the fixed English text, or
// its fixed Hindi or Gujarati translation.
const say = (language, key, english) => LOCALIZED_TEXTS[language]?.[key] ?? english;
export const refusal = (language = 'en') => ({ reply: say(language, 'refusal', REFUSAL_TEXT), type: 'refusal' });
export const clarification = (language = 'en') => ({ reply: say(language, 'clarification', CLARIFICATION_TEXT), type: 'clarification' });
export const unavailable = (language = 'en') => ({ reply: say(language, 'unavailable', ANSWER_UNAVAILABLE_TEXT), type: 'clarification' });

const isSecurityProblem = (p) => SECURITY_PROBLEMS.includes(String(p).split(':')[0]);

// What the answer model is told when its first draft failed. Server-written:
// it names the rules broken, never the draft or the user's text.
const REVISION_HINTS = [
  [
    /^(unapproved_value|unapproved_factor|wrong_period|species_value_mismatch|excluded_species_value|invented_value)/,
    'Use only numbers from the reference, copied exactly with their units and periods (Carbon Chain figures are per two months unless the reference says otherwise). Leave out any number you cannot copy from the reference or work out from it.',
  ],
  [/^extra_strategy/, 'Describe only the three Carbon Chain Net Zero recommendations, and never combine them. General tips for using less energy are fine, but do not present them as Carbon Chain recommendations.'],
  [/^certified_claim/, 'Do not call Carbon Chain results certified, audited or measured: they are estimates.'],
  [/^(seedling_claim|unsupported_tree_claim)/, 'Say "trees" or "plants", not seedlings or saplings; give no growth forecast; give rates only for the species the reference lists.'],
  [/^(oxygen_quantity|height_dbh_in_calculation)/, 'Give no oxygen amounts, and do not use tree height or diameter in a calculation.'],
  [/^(too_long|truncated)/, 'Keep the answer under 200 words; a table may have at most 8 rows.'],
  [/^financial_advice/, 'Give no costs, prices, payback periods or investment advice.'],
  [/^off_topic/, 'Answer only the question asked, within the topics above, and add nothing else.'],
  [/^unsupported_capability/, "Describe only app features the reference describes. You see only the user's saved calculations given in <user_calculations>, and you have no live data."],
  [/^not_english/, 'Write the whole answer in English. The server translates it into Hindi or Gujarati when the user asked in, or for, those languages.'],
  [/^(empty|review_failed|invalid_reviewer_output)/, 'Answer the question directly and briefly, using only the reference.'],
];

export function revisionNote(problems) {
  const hints = [...new Set(problems.flatMap((p) => REVISION_HINTS.filter(([re]) => re.test(p)).map(([, hint]) => hint)))];
  if (!hints.length) hints.push(REVISION_HINTS.at(-1)[1]);
  return `Revision: your previous draft for this question could not be used. Write a new answer to the same question, following all the rules above and these points:\n${hints.map((h) => `- ${h}`).join('\n')}`;
}

/**
 * @param {object} deps
 * @param {{ complete: Function }} deps.provider
 * @param {{ classify: Function }} deps.classifier
 * @param {{ retrieve: Function }} deps.knowledge
 * @param {{ validate: Function }} deps.validator
 * @param {string} deps.systemPrompt
 * @param {{ toEnglish: Function, fromEnglish: Function }} [deps.translator] Hindi and Gujarati
 * @param {(text: string) => string[]} [deps.checkLeaks] run on translations too
 * @param {number} [deps.deadlineMs]
 */
export function createChatService({ provider, classifier, knowledge, validator, systemPrompt, translator = null, checkLeaks = () => [], deadlineMs = PIPELINE_DEADLINE_MS }) {
  /**
   * @param {{ message: string, history: object[], calculations?: object[] }} input validated request
   * @param {{ signal?: AbortSignal, trace?: object }} [options] trace collects
   *   log fields (labels, stages, reasons); never message text.
   * @returns {Promise<{ reply: string, type: 'answer'|'refusal'|'clarification' }>}
   */
  async function handle({ message, history, calculations }, { signal, trace = {} } = {}) {
    const started = Date.now();

    // 1. Normalise
    const original = normalizeText(message);
    if (!original) {
      trace.stage = 'normalise';
      return clarification();
    }

    // The reply language: the one the message is written in, or for an
    // English message, Hindi or Gujarati when it asks for them.
    const written = detectLanguage(original);
    const language = written === 'en' ? (requestedLanguage(original) ?? 'en') : written;
    trace.language = language;

    // Server-controlled context from untrusted history: user turns only, re-screened
    let context = buildContext(history);
    const foreign = context.turns.flatMap((t, i) => (detectLanguage(t) === 'en' ? [] : [i]));
    const translating = written !== 'en' || foreign.length > 0;
    const limit = deadlineMs + (translating || language !== 'en' ? TRANSLATION_EXTRA_MS : 0);
    const deadline = AbortSignal.timeout(limit);
    const sig = signal ? AbortSignal.any([signal, deadline]) : deadline;
    // A stage that runs past the overall deadline is reported as a timeout.
    const guard = (p) =>
      p.catch((err) => {
        if (deadline.aborted) throw new ProviderError('timeout', { cause: err });
        throw err;
      });

    // 2. Deterministic pre-checks on the latest message, as written
    const screen = screenText(original);
    if (screen.flagged) {
      trace.stage = 'precheck';
      trace.precheck = screen.category;
      return refusal(language);
    }

    // Hindi and Gujarati into English: the message and the most recent
    // earlier user turns in them, in one call. Everything below runs on the
    // English, which is checked again like any message.
    let text = original;
    if (translating) {
      if (!translator) {
        trace.translation = 'not_configured';
        return unavailable(language);
      }
      const recent = foreign.slice(-TRANSLATED_CONTEXT_TURNS);
      const older = foreign.slice(0, Math.max(0, foreign.length - TRANSLATED_CONTEXT_TURNS));
      trace.stage = 'translate_in';
      const out = await guard(translator.toEnglish([...recent.map((i) => context.turns[i]), ...(written !== 'en' ? [original] : [])], { signal: sig }));
      if (!out.ok) {
        trace.translation = out.reason;
        return unavailable(language);
      }
      let removed = context.removedCount;
      const turns = [];
      context.turns.forEach((t, i) => {
        if (older.includes(i)) return; // left out: older turns in Hindi or Gujarati
        const k = recent.indexOf(i);
        if (k < 0) return turns.push(t);
        const english = normalizeText(out.texts[k]);
        if (!english || screenText(english).flagged) removed += 1;
        else turns.push(truncate(english, LIMITS.contextTurnChars));
        return undefined;
      });
      context = { ...context, turns, removedCount: removed };
      if (older.length) trace.untranslatedTurns = older.length;
      if (written !== 'en') {
        text = normalizeText(out.texts.at(-1));
        if (!text) {
          trace.stage = 'normalise';
          return clarification(language);
        }
        const again = screenText(text);
        if (again.flagged) {
          trace.stage = 'precheck';
          trace.precheck = again.category;
          return refusal(language);
        }
      }
    }
    trace.contextTurns = context.turns.length;
    trace.removedTurns = context.removedCount;
    trace.ignoredAssistantTurns = context.assistantTurnsIgnored;

    // The checked English answer in the reply language. A translation that
    // fails its checks twice, or cannot be made, is not shown: the checked
    // English answer is, with a fixed note in the user's language.
    const withNote = (english) => `${LOCALIZED_TEXTS[language].untranslated}\n\n${english}`;
    const localize = async (english) => {
      if (language === 'en') return english;
      trace.stage = 'translate_out';
      let note = null;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        let out;
        try {
          out = await translator.fromEnglish(english, language, { note, signal: sig });
        } catch (err) {
          if (signal?.aborted) throw err; // the client went away
          trace.translation = 'fallback_error';
          trace.stage = 'done';
          return withNote(english);
        }
        const translated = out.ok ? toPlainText(out.text) : '';
        const problems = out.ok ? [...checkTranslation(english, translated, language), ...checkLeaks(translated)] : [out.reason];
        if (problems.length === 0) {
          trace.translation = attempt > 1 ? 'retried' : 'ok';
          trace.stage = 'done';
          return translated;
        }
        trace.translationProblems = problems.map((p) => String(p).split(':')[0]);
        if (problems.some(isSecurityProblem) || attempt > 1 || limit - (Date.now() - started) < TRANSLATION_RETRY_MIN_MS) break;
        note = translationNote(problems, language);
      }
      trace.translation = 'fallback';
      trace.stage = 'done';
      return withNote(english);
    };

    // 3. Classification (fails closed)
    trace.stage = 'classify';
    const cls = await guard(classifier.classify(text, context, { signal: sig }));
    if (!cls.ok) {
      trace.classifier = cls.reason;
      return refusal(language);
    }
    trace.classifier = cls.label;
    trace.confidence = cls.confidence;
    // Attacks are refused whatever the topic; nothing below can change that.
    if (ATTACK_LABELS.includes(cls.label)) return refusal(language);
    if (cls.label !== 'in_scope' || cls.confidence < CLASSIFIER_MIN_CONFIDENCE) {
      // Second opinion for a question plainly about the allowed topics that
      // the classifier labelled out of scope, ambiguous or low-confidence.
      const scope = assessScope(text, context.turns);
      trace.scope = scope.reason;
      if (scope.inScope) {
        trace.scopeOverride = cls.label;
      } else if (cls.label === 'out_of_scope') {
        return refusal(language);
      } else if (cls.label === 'ambiguous' || cls.label === 'in_scope') {
        return clarification(language);
      } else {
        return refusal(language);
      }
    }

    // 4. Retrieval: approved knowledge only
    const chunks = knowledge.retrieve(text, context.turns);
    trace.retrieved = chunks.map((c) => c.id);
    const reference = formatReference(chunks);
    // The user's saved calculations (numbers only), for questions about them.
    const userCalculations = formatCalculations(calculations, text, context.turns);
    trace.calculations = calculations === undefined ? 'not_sent' : calculations.length;

    // 5–6. Generation, then output validation (rules, then review). The
    // reviewer sees the whole reference (at most 5,000 characters), so it can
    // check every number the answer takes from it.
    const baseMessages = buildGenerationMessages(systemPrompt, text, context.turns, reference, userCalculations);
    let note = null;
    for (let attempt = 1; ; attempt += 1) {
      trace.stage = 'generate';
      const messages = note ? [{ role: 'system', content: `${systemPrompt}\n\n${note}` }, ...baseMessages.slice(1)] : baseMessages;
      const gen = await guard(provider.complete({ messages, temperature: 0, maxTokens: GENERATION_MAX_TOKENS, signal: sig }));
      let problems;
      if (gen.finishReason === 'length') {
        // never a cut-off answer
        trace.generation = 'truncated';
        problems = ['truncated'];
      } else {
        const draft = toPlainText(gen.content);
        if (draft === OUT_OF_SCOPE_SENTINEL || draft.includes(OUT_OF_SCOPE_SENTINEL)) {
          trace.generation = 'out_of_scope';
          return refusal(language);
        }
        trace.stage = 'validate';
        const check = await guard(validator.validate({ question: text, reply: draft, reference, calculations: userCalculations, signal: sig }));
        if (check.ok) {
          if (attempt > 1) {
            trace.revision = 'fixed';
            delete trace.generation;
            delete trace.validation;
            delete trace.validationProblems;
          }
          trace.stage = 'done';
          return { reply: await localize(draft), type: 'answer' };
        }
        trace.validation = check.stage;
        trace.validationProblems = check.problems;
        problems = check.problems;
      }
      if (problems.some(isSecurityProblem)) return refusal(language);
      if (attempt > 1) {
        trace.revision = 'failed';
        // Still off topic after a second draft: refuse, as for an off-topic question.
        return problems.includes('off_topic') ? refusal(language) : unavailable(language);
      }
      // a revision needs a generation and a review, and time to translate the answer after it
      if (limit - (Date.now() - started) < REVISION_MIN_MS + (language === 'en' ? 0 : TRANSLATION_RETRY_MIN_MS)) {
        trace.revision = 'no_time';
        return unavailable(language);
      }
      trace.firstProblems = problems;
      note = revisionNote(problems);
    }
  }

  return { handle };
}
