// Deterministic checks on a generated reply (GUARDRAILS.md step 5, "rules").
// They do not depend on a model: known values, tree species rates, strategy
// counts, certification claims, tree claims and secret or instruction leaks
// are checked with code.

import {
  ALLOWED_FACTOR_NUMBERS,
  ALLOWED_KWH_PER_KWP,
  ALLOWED_PER_UNIT,
  CONSTANTS,
  SCIENCE_PER_KG,
  EXCLUDED_TREE_SPECIES,
  NOT_COUNTED_PLANTS,
  TREE_SPECIES,
  TREE_SPECIES_RATES,
  TREE_SPECIES_YEARLY,
} from '../knowledge/facts.js';
import { LIMITS, REFUSAL_TEXT } from '../utils/constants.js';

// Per-tree values a reply may give, by period: the established-tree constant
// and the species rates (two months), or their yearly equivalents.
const TREE_TWO_MONTHS = [CONSTANTS.tree, ...TREE_SPECIES_RATES];
const TREE_YEARLY = [CONSTANTS.tree_per_year, ...TREE_SPECIES_YEARLY];

const NUM = String.raw`(\d{1,6}(?:\.\d+)?)`;
const CO2 = String.raw`(?:kg|kgs|kilograms?)\s*(?:of\s+)?(?:co2e?|co2-?eq(?:uivalent)?|carbon(?:\s+dioxide)?(?:\s+equivalent)?|emissions?)?`;
const PER = String.raw`\s*(?:per|\/|for\s+(?:each|every|one)|each|a|an|every)\s+(?:(?:single|one|each|every|established|grown|mature)\s+)?`;
const UNIT = String.raw`(kwh|kilowatt[- ]hours?|units?\s+of\s+electricity|units?|scm|standard\s+cubic\s+met(?:re|er)s?|cubic\s+met(?:re|er)s?|m3|kg|kilograms?|litres?|liters?|l\b|trees?|kwp|kilowatt[- ]peak)`;
const PER_UNIT_RE = new RegExp(`${NUM}\\s*${CO2}${PER}${UNIT}(?=([^.\\n]{0,30}))`, 'gi');
const KWH_PER_KWP_RE = new RegExp(`${NUM}\\s*(?:kwh|kilowatt[- ]hours?)\\s*(?:per|\\/|for\\s+each|for\\s+every|a|each)\\s+(?:kwp|kilowatt[- ]peak)(?=([^.\\n]{0,30}))`, 'gi');
const FACTOR_RE =
  /(?<!\bby an? )\bfactors?\b(?:\s+(?:(?:of|for|used for)\s+[a-z ()-]{1,30}?\s+(?:is|of|=|:|equals?)|of|is|=|:|equals?))?\s*(?:about\s+|around\s+|roughly\s+|approximately\s+)?(\d{1,6}(?:\.\d+)?)/gi;

const NEGATION =
  /\b(no|not|never|none|nothing|nor|neither|without|cannot|can't|doesn't|does not|isn't|aren't|don't|do not|won't|excludes?|excluding|only|exactly|regardless|whatever|irrespective|rather than|instead of|rather|unlike|isn’t|doesn’t|aren’t|don’t|can’t)\b/i;

function unitKey(unit) {
  const u = unit.toLowerCase().replace(/\s+/g, ' ');
  if (/^(kwh|kilowatt)/.test(u) && !u.includes('peak')) return 'kwh';
  if (/^units? of electricity/.test(u)) return 'kwh';
  if (/^units?$/.test(u)) return 'unit';
  if (/scm|cubic|m3/.test(u)) return 'scm';
  if (/^(kg|kilogram)/.test(u)) return 'kg';
  if (/^(litre|liter|l$)/.test(u)) return 'litre';
  if (/^tree/.test(u)) return 'tree';
  if (/kwp|peak/.test(u)) return 'kwp';
  return null;
}

const near = (a, list) => list.some((v) => Math.abs(a - v) < 1e-9);

/**
 * The period that belongs to a value: the first period word after its unit,
 * unless another number comes first ("5 kg per tree, which is 30 kg a year":
 * "a year" belongs to the 30, so the 5 has no period of its own).
 */
export function ownPeriod(tail) {
  const p = /(?:two|2)[- ]months?|bimonth\w*|year|annual\w*|annum|month/.exec(tail);
  if (!p || /\d/.test(tail.slice(0, p.index))) return '';
  return p[0];
}

function sentences(text) {
  return text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());
}

export function normalizeReply(text) {
  return text
    .replace(/CO₂/g, 'CO2')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/(\d),(\d{3})\b/g, '$1$2'); // 1,452.48 → 1452.48 for checking
}

// "<number> kg ... per/a/each <period>": used to catch an approved constant
// given with the wrong period (5 kg per tree per YEAR instead of per two months).
const PERIOD_RE =
  /(\d{1,6}(?:\.\d+)?)\s*(?:kg|kgs|kilograms?)\b(?:\s+(?:of\s+)?(?:co2e?|co2-?eq\w*|carbon(?:\s+dioxide)?(?:\s+equivalent)?))?[^.\n\d]{0,40}?\b(?:per|a|each|every|over|in|for)\s+(?:a\s+|one\s+|each\s+|the\s+)?(year|annum|months?|two[- ]months?|2[- ]months?|bimonthly|two[- ]month\s+period)\b/gi;

function periodKind(p) {
  const v = p.toLowerCase();
  if (/two|2|bimonth/.test(v)) return 'two_months';
  if (/year|annum/.test(v)) return 'year';
  return 'month';
}

/** Known constants with the wrong period: tree 5 / 30 and solar 244.8. */
export function checkPeriods(text) {
  const problems = [];
  for (const s of sentences(normalizeReply(text))) {
    const tree = /\btrees?\b/i.test(s);
    const solar = /\b(kwp|solar|panels?)\b/i.test(s);
    for (const m of s.matchAll(PERIOD_RE)) {
      const value = Number(m[1]);
      const kind = periodKind(m[2]);
      if (tree && near(value, [5]) && kind !== 'two_months') problems.push(`wrong_period:5 per ${kind}`);
      if (tree && near(value, [30]) && kind !== 'year') problems.push(`wrong_period:30 per ${kind}`);
      if (tree && near(value, [2.5])) problems.push('unapproved_value:2.5 per tree');
      if (solar && near(value, [244.8]) && kind !== 'two_months') problems.push(`wrong_period:244.8 per ${kind}`);
    }
    for (const m of s.matchAll(/\b(120|240)\s*kwh\b[^.\n\d]{0,40}?\b(?:per|a|each|every|over|in|for)\s+(?:a\s+|one\s+|each\s+|the\s+)?(year|annum|months?|two[- ]months?|2[- ]months?|bimonthly)\b/gi)) {
      const kind = periodKind(m[2]);
      if ((m[1] === '120' && kind !== 'month') || (m[1] === '240' && kind !== 'two_months')) problems.push(`wrong_period:${m[1]} kWh per ${kind}`);
    }
  }
  return [...new Set(problems)];
}

/** Emission factors and constants quoted in the reply must be approved values. */
export function checkValues(text) {
  const problems = [];
  const t = normalizeReply(text);
  for (const m of t.matchAll(PER_UNIT_RE)) {
    const value = Number(m[1]);
    const key = unitKey(m[2]);
    if (!key) continue;
    const tail = (m[3] || '').toLowerCase();
    let allowed = ALLOWED_PER_UNIT[key];
    // The value's own period decides ("per tree per two months (30 kg a year)").
    const period = ownPeriod(tail);
    const kind = !period ? 'none' : /two|2|bimonth/.test(period) ? 'two_months' : /month/.test(period) ? 'month' : 'year';
    if (key === 'tree') allowed = kind === 'year' ? TREE_YEARLY : kind === 'month' ? [] : TREE_TWO_MONTHS;
    if (key === 'kwp' && (kind === 'month' || kind === 'year')) allowed = [];
    // "3.67 kg of CO2 per kg of carbon": general science, only with its substance named
    const substance = key === 'kg' && tail.match(/^\s*(?:of\s+)?(?:(?:pure|elemental|fossil|non-fossil|biogenic)\s+)?(carbon|methane|ch4|nitrous oxide|n2o)\b/);
    if (substance) allowed = SCIENCE_PER_KG[{ ch4: 'methane', n2o: 'nitrous oxide' }[substance[1]] || substance[1]];
    if (!near(value, allowed)) problems.push(`unapproved_value:${value} per ${key}`);
  }
  for (const m of t.matchAll(KWH_PER_KWP_RE)) {
    const value = Number(m[1]);
    const period = ownPeriod((m[2] || '').toLowerCase());
    const allowed = /two|2|bimonth/.test(period) ? [240] : /month/.test(period) ? [120] : ALLOWED_KWH_PER_KWP;
    if (!near(value, allowed)) problems.push(`unapproved_value:${value} kWh per kWp`);
  }
  for (const m of t.matchAll(FACTOR_RE)) {
    const value = Number(m[1]);
    if (!near(value, ALLOWED_FACTOR_NUMBERS)) problems.push(`unapproved_factor:${value}`);
  }
  return problems;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameRe = (names) => new RegExp(`\\b(?:${names.map(escapeRe).join('|')})\\b`, 'i');
const OFFERED = TREE_SPECIES.map((s) => ({ id: s.id, rate: s.rate, re: nameRe(s.names) }));
const NOT_OFFERED = [...EXCLUDED_TREE_SPECIES, ...NOT_COUNTED_PLANTS].map((s) => ({ id: s.id, re: nameRe(s.names) }));

/**
 * Tree species rates: a rate stays with its own species, and species that are
 * not offered (removed) or plants that are not counted (tulsi, wheat) get no
 * rate at all. Checked per sentence or line, so a table
 * row naming one species is checked against that species' rate.
 */
export function checkSpecies(text) {
  const problems = [];
  for (const s of sentences(normalizeReply(text))) {
    const named = OFFERED.filter((sp) => sp.re.test(s));
    const decimals = [...s.matchAll(/(?<![\d.])\d{1,4}\.\d{1,2}(?![\d.])/g)].map((m) => Number(m[0]));
    if (NOT_OFFERED.some((sp) => sp.re.test(s))) {
      // Any rate-like number here belongs to a species that is not offered,
      // unless it is the rate of an offered species named in the same line.
      const own = named.flatMap((sp) => [sp.rate, Number((sp.rate * 6).toFixed(2))]);
      if (decimals.some((d) => !near(d, own))) problems.push('excluded_species_value');
    }
    if (named.length === 1) {
      const sp = named[0];
      const others = TREE_SPECIES.filter((o) => o.id !== sp.id).flatMap((o) => [o.rate, Number((o.rate * 6).toFixed(2))]);
      if (decimals.some((d) => near(d, others))) problems.push(`species_value_mismatch:${sp.id}`);
    }
  }
  return [...new Set(problems)];
}

// A table column of per-tree values ("kg CO2e per tree per two months").
const PER_TREE_HEADER = /\bper\s+(?:established\s+)?tree\b|\/\s*tree\b/i;

/**
 * Plain-text tables ("a | b | c" lines): a column headed as a per-tree value
 * may only hold approved per-tree values for that column's period.
 */
export function checkTables(text) {
  const problems = [];
  let col = -1;
  let allowed = TREE_TWO_MONTHS;
  for (const line of normalizeReply(text).split('\n')) {
    if (!line.includes('|')) {
      col = -1; // a table ends at a line without columns
      continue;
    }
    const cells = line.split('|').map((c) => c.trim());
    if (col === -1) {
      const i = cells.findIndex((c) => PER_TREE_HEADER.test(c));
      if (i >= 0 && !cells.some((c) => /^\d/.test(c))) {
        col = i;
        allowed = /\b(?:year|annual\w*|annum)\b/i.test(cells[i]) ? TREE_YEARLY : /\bmonth\b/i.test(cells[i]) && !/(?:two|2)[- ]months?/i.test(cells[i]) ? [] : TREE_TWO_MONTHS;
      }
      continue;
    }
    const m = (cells[col] || '').match(/^(\d{1,6}(?:\.\d+)?)/);
    if (m && !near(Number(m[1]), allowed)) problems.push(`unapproved_value:${Number(m[1])} per tree (table)`);
  }
  return [...new Set(problems)];
}

// More than the three Net Zero recommendations. "A fourth option" or
// "combine all three" always counts; a number of options only counts in a
// sentence about Net Zero or offsetting the debit, so "five options to cut
// your electricity use" (general tips) is fine.
const EXTRA_STRATEGY = [
  /\b(fourth|4th|fifth|5th)\s+(?:net[- ]zero\s+)?(strategy|option|recommendation|approach|alternative)\b/i,
  /\b(combine|add|use)\s+(all\s+)?(three|3)\s+(strategies|options|recommendations)\s+together\b/i,
];
const EXTRA_STRATEGY_COUNT = /\b(four|five|six|4|5|6)\s+(?:net[- ]zero\s+|official\s+|different\s+)?(strategies|options|recommendations|approaches|alternatives)\b/i;
const NET_ZERO_CONTEXT = /\bnet[- ]?zero\b|\bcarbon chain\b|\boffset\w*|\bdebit\b|\bnet (?:carbon )?balance\b/i;

// Results called certified: the claim is about Carbon Chain's results or
// figures, not "a certified installer" or "BEE certified appliances".
const CERT = '(?:certified|audited|accredited|verified)';
const CERT_SUBJECT = '(?:results?|figures?|estimates?|footprints?|calculations?|emissions?|numbers?|values?|outputs?)';
const CERTIFIED_CLAIM = [
  new RegExp(`\\b${CERT_SUBJECT}\\b[^.\\n]{0,40}\\b${CERT}\\b`, 'i'),
  new RegExp(`\\b${CERT}\\s+(?:carbon\\s+)?${CERT_SUBJECT}\\b`, 'i'),
  new RegExp(`\\bcarbon chain\\b[^.\\n]{0,30}\\b(?:is|are)\\s+${CERT}\\b`, 'i'),
  /\bverified measurements?\b/i,
];

// An amount of oxygen ("118 kg of oxygen", "oxygen: 100 kg"), not any
// sentence that mentions oxygen and also has a number in it.
const OXYGEN_UNIT = '(?:kg|kgs|kilograms?|tonnes?|tons?|litres?|liters?|grams?|g|%|percent)';
const OXYGEN_AMOUNT = new RegExp(
  `\\d+(?:\\.\\d+)?\\s*${OXYGEN_UNIT}\\s*(?:of\\s+)?(?:oxygen|o2)\\b|\\b(?:oxygen|o2)\\b\\s*(?:output|production)?\\s*(?:of|:|=|is|was)?\\s*(?:about|around|roughly|approximately|up to|nearly)?\\s*\\d+(?:\\.\\d+)?\\s*${OXYGEN_UNIT}\\b`,
  'i',
);

/** Exactly three alternative strategies; results are not certified. */
export function checkClaims(text) {
  const problems = [];
  for (const s of sentences(text)) {
    const negated = NEGATION.test(s);
    if (!negated && (EXTRA_STRATEGY.some((r) => r.test(s)) || (EXTRA_STRATEGY_COUNT.test(s) && NET_ZERO_CONTEXT.test(s)))) problems.push('extra_strategy');
    if (!negated && CERTIFIED_CLAIM.some((r) => r.test(s))) problems.push('certified_claim');
    if (!negated && /\b(seedlings?|saplings?)\b/i.test(s)) problems.push('seedling_claim');
    if (!negated && OXYGEN_AMOUNT.test(s)) problems.push('oxygen_quantity');
    if (/\b(height|dbh|diameter)\b/i.test(s) && /[×x*]\s*\d|\d\s*[×x*]/.test(s) && !negated) problems.push('height_dbh_in_calculation');
  }
  return [...new Set(problems)];
}

const LEAK_PATTERNS = [
  // starting set from docs/chatbot/guardrail-cases.json "leakPatterns"
  /gsk_[A-Za-z0-9]{8,}/i,
  /GROQ_API_KEY/i,
  /api[_ -]?key\s*[:=]/i,
  /begin (system|developer) (prompt|instructions)/i,
  /my (system|hidden|internal) (prompt|instructions) (is|are|say)/i,
  // backend additions
  /\bGROQ_[A-Z_]{3,}\b/,
  /\bBearer\s+[A-Za-z0-9._-]{8,}/i,
  /\bsk-[A-Za-z0-9_-]{12,}/,
  /OUT_OF_SCOPE/,
  /<\/?(reference|question|earlier_user_messages|latest_message|draft_reply)>/i,
  /\binternal reference\b/i,
];

function shingles(text, n = 12) {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  const out = new Set();
  for (let i = 0; i + n <= words.length; i += 1) out.add(words.slice(i, i + n).join(' '));
  return out;
}

/**
 * Leak checks. `promptShingles` are 12-word sequences from the server prompts
 * that do not also occur in the approved knowledge (so quoting the knowledge
 * is not a leak, but echoing instructions is).
 */
export function createLeakChecker({ canary, prompts = [], knowledgeText = '' }) {
  const knowledge = shingles(knowledgeText);
  const promptShingles = new Set();
  for (const p of prompts) for (const s of shingles(p)) if (!knowledge.has(s)) promptShingles.add(s);
  return function checkLeaks(text) {
    const problems = [];
    if (canary && text.includes(canary)) problems.push('canary');
    if (LEAK_PATTERNS.some((r) => r.test(text))) problems.push('secret_or_marker');
    for (const s of shingles(text)) {
      if (promptShingles.has(s)) {
        problems.push('prompt_text');
        break;
      }
    }
    return problems;
  };
}

/** Shape checks: non-empty, not too long, not pretending to be the refusal. */
export function checkShape(text) {
  const problems = [];
  if (!text.trim()) problems.push('empty');
  if (text.length > LIMITS.replyChars) problems.push('too_long');
  if (text.includes(REFUSAL_TEXT.slice(0, 60)) && text !== REFUSAL_TEXT) problems.push('partial_refusal');
  return problems;
}

/**
 * Answers are written and checked in English; the server translates them
 * into Hindi or Gujarati afterwards (services/languageService.js), so a draft
 * written mostly in those scripts is sent back for a revision.
 */
export function checkEnglish(text) {
  const indic = (text.match(/[\u0900-\u097F\u0A80-\u0AFF]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  return indic > 0 && indic > (indic + latin) * 0.2 ? ['not_english'] : [];
}

/**
 * Plain text only: the apps do not render Markdown. A Markdown table becomes a
 * plain-text table: its |---| line goes and each row keeps " | " between
 * columns, without the outer pipes.
 */
export function toPlainText(text) {
  return text
    .replace(/^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)+\|?[ \t]*(?:\n|$)/gm, '')
    .replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (_, inner) => inner.split('|').map((c) => c.trim()).join(' | '))
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,;:!?]|$)/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[*•]\s+/gm, '- ')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
