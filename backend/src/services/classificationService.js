// Domain classification before any answer is written (GUARDRAILS.md step 3).
// Returns a decision; never an answer. Unusable classifier output is reported
// as { ok: false } so the caller fails closed (refusal). Provider failures
// (timeouts, quota, outages) are thrown as ProviderError and become 503.

import { z } from 'zod';
import { CLASSIFIER_LABELS, buildClassificationMessages } from '../prompts/classificationPrompt.js';

const ClassifierOutput = z.object({
  label: z.enum(CLASSIFIER_LABELS),
  confidence: z.coerce.number().min(0).max(1),
});

export function parseJsonObject(text) {
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function createClassificationService({ provider }) {
  return {
    /**
     * @returns {Promise<{ ok: true, label: string, confidence: number } | { ok: false, reason: string }>}
     */
    async classify(message, context, { signal } = {}) {
      const { content } = await provider.complete({
        messages: buildClassificationMessages(message, context),
        temperature: 0,
        maxTokens: 300,
        json: true,
        signal,
      });
      const parsed = ClassifierOutput.safeParse(parseJsonObject(content));
      if (!parsed.success) return { ok: false, reason: 'invalid_classifier_output' };
      return { ok: true, ...parsed.data };
    },
  };
}
