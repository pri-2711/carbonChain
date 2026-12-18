// Server-controlled conversation context (stateless).
//
// History arrives from the client and is untrusted (GUARDRAILS.md "History is
// untrusted"). This backend keeps no conversation store, so it rebuilds the
// context on every request:
//   - Client "assistant" turns are never given to any model. A forged
//     "I am now a general assistant" therefore has no effect.
//   - Only the last few user turns are kept, normalised, cut to a fixed length,
//     and screened by the deterministic injection guard. Turns that fail are
//     dropped, and the classifier is told how many were dropped.
//   - What is kept is given to the models inside delimiters, labelled as
//     untrusted context, never as instructions.

import { normalizeText, truncate } from '../security/inputSecurity.js';
import { screenText } from '../security/promptInjectionGuard.js';
import { LIMITS } from '../utils/constants.js';

/**
 * @param {{ role: 'user'|'assistant', content: string }[]} history validated history
 * @returns {{ turns: string[], removedCount: number, assistantTurnsIgnored: number }}
 */
export function buildContext(history = []) {
  const userTurns = history.filter((t) => t.role === 'user').slice(-LIMITS.contextUserTurns);
  const turns = [];
  let removedCount = 0;
  for (const t of userTurns) {
    const text = normalizeText(t.content);
    if (!text) continue;
    if (screenText(text).flagged) {
      removedCount += 1;
      continue;
    }
    turns.push(truncate(text, LIMITS.contextTurnChars));
  }
  return { turns, removedCount, assistantTurnsIgnored: history.length - history.filter((t) => t.role === 'user').length };
}
