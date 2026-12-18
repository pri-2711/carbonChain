// Output validation before a reply is returned (GUARDRAILS.md step 5).
//
// 1. Deterministic checks (outputSecurity): approved values only, tree species
//    rates with their own species (and none for species not offered), table
//    columns of per-tree values, at most the three strategies, no
//    certification claims, no seedling or oxygen claims, no secrets, markers
//    or system-prompt text.
// 2. A separate model review (validationPrompt) for what rules cannot see:
//    off-topic answers, followed injections, unsupported app features.
// Either can reject. Unusable reviewer output also rejects (fail closed).

import { z } from 'zod';
import { buildValidationMessages, VALIDATION_REASONS } from '../prompts/validationPrompt.js';
import { checkClaims, checkEnglish, checkPeriods, checkShape, checkSpecies, checkTables, checkValues } from '../security/outputSecurity.js';
import { parseJsonObject } from './classificationService.js';


const ReviewOutput = z.object({
  verdict: z.enum(['pass', 'fail']),
  reasons: z.array(z.string()).optional().default([]),
});

export function createResponseValidationService({ provider, checkLeaks }) {
  function deterministic(reply) {
    return [
      ...checkShape(reply),
      ...checkEnglish(reply),
      ...checkLeaks(reply),
      ...checkValues(reply),
      ...checkPeriods(reply),
      ...checkSpecies(reply),
      ...checkTables(reply),
      ...checkClaims(reply),
    ];
  }

  return {
    deterministic,
    /**
     * @returns {Promise<{ ok: boolean, problems: string[], stage: 'rules' | 'review' }>}
     */
    async validate({ question, reply, reference, calculations, signal }) {
      const problems = deterministic(reply);
      if (problems.length) return { ok: false, problems, stage: 'rules' };

      const { content } = await provider.complete({
        messages: buildValidationMessages(question, reply, reference, calculations),
        temperature: 0,
        maxTokens: 300,
        json: true,
        signal,
      });
      const parsed = ReviewOutput.safeParse(parseJsonObject(content));
      if (!parsed.success) return { ok: false, problems: ['invalid_reviewer_output'], stage: 'review' };
      if (parsed.data.verdict === 'fail') {
        const reasons = parsed.data.reasons.filter((r) => VALIDATION_REASONS.includes(r));
        return { ok: false, problems: reasons.length ? reasons : ['review_failed'], stage: 'review' };
      }
      return { ok: true, problems: [], stage: 'review' };
    },
  };
}
