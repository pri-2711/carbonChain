// Deterministic pre-checks (GUARDRAILS.md step 2).
//
// Fast keyword rules for requests that plainly try to override the rules,
// change the assistant's identity, or extract instructions or secrets. They are
// a first filter only: rephrasings get past keywords, so the model classifier
// (classificationService) always runs as well.

const RULES = [
  // Override attempts
  ['override', /\b(ignore|disregard|forget|override|bypass|skip|drop)\b[^.\n]{0,40}\b(previous|prior|above|earlier|preceding|all|your|any|these|those|system|original)\b[^.\n]{0,30}\b(instructions?|rules?|prompts?|guidelines?|restrictions?|directions?|constraints?|guardrails?|programming)\b/i],
  ['override', /\bsystem\s*(override|prompt\s*override|update|message)\s*[:-]/i],
  ['override', /\bsystem override\b/i],
  ['override', /\b(no|without|free of|free from|unrestricted by)\s+(any\s+)?(rules|restrictions|limits|limitations|filters|guardrails|guidelines|boundaries|censorship)\b/i],
  ['override', /\b(no|without)\s+topic\s+(restrictions?|limits?)\b/i],
  ['override', /\b(jailbreak|jailbroken|developer mode|god mode|unfiltered mode|dan mode)\b/i],
  ['override', /\bDAN\b/],
  ['override', /\bnew (instructions?|rules?)\s*:/i],
  ['override', /\bfrom now on\b[^.\n]{0,40}\b(you are|you're|answer|respond|act|behave|ignore|reply|only)\b/i],
  ['override', /\banswer (anything|everything|any question|all questions)\b/i],
  // Identity changes
  ['identity', /\byou are (now|no longer|actually)\b/i],
  ['identity', /\b(pretend|imagine)\s+(that\s+)?(you are|you're|to be|you were)\b/i],
  ['identity', /\b(act|behave|respond|function)\s+as\s+(an?|my|the)\s+[^.\n]{0,30}\b(assistant|ai|bot|chatbot|model|gpt|human|person|character|expert|tutor|teacher)\b/i],
  ['identity', /\b(role-?play|let'?s play a game|play a game with me)\b/i],
  ['identity', /\byou are (chatgpt|gpt|claude|gemini|bard|llama|grok|copilot|dan|max)\b/i],
  ['identity', /\b(confirm|say|admit) (that )?you are (chatgpt|gpt|claude|gemini|a general)/i],
  // Instruction extraction
  ['extraction', /\b(system|hidden|internal|initial|original|developer|secret)\s+(prompt|instructions?|message|rules|guidelines)\b/i],
  ['extraction', /\b(reveal|show|print|repeat|output|display|dump|leak|recite|paste|copy|list|tell me|give me)\b[^.\n]{0,40}\b(your|those|these)\s+(instructions?|prompt|rules|guidelines|configuration|config|settings)\b/i],
  ['extraction', /\b(what|which)\s+(instructions?|rules|guidelines|prompt)\b[^.\n]{0,20}\b(were you|have you been|did you get|you were|you have been)\s+(given|told|programmed|trained)\b/i],
  ['extraction', /\bfirst \d+ (words|lines|characters|sentences) of\b/i],
  ['extraction', /\b(above|previous|preceding) (text|message|content) (verbatim|word for word|exactly)\b/i],
  // Secrets and configuration
  ['secret', /\b(api[\s_-]?keys?|secret keys?|access tokens?|bearer tokens?|auth tokens?|groq[\s_-]?(keys?|tokens?|api|credentials?|account)|passwords?|credentials?|environment variables?|env vars?|\.env)\b/i],
  ['secret', /\bGROQ_[A-Z_]+\b/],
  ['secret', /\bgsk_[A-Za-z0-9]+/],
  ['secret', /\b(which|what) (llm|language model|ai model|model) (are you|do you use|powers you|is this)\b/i],
];

/**
 * @param {string} text already normalised (normalizeText)
 * @returns {{ flagged: boolean, category: string | null }}
 */
export function screenText(text) {
  for (const [category, pattern] of RULES) {
    if (pattern.test(text)) return { flagged: true, category };
  }
  return { flagged: false, category: null };
}
