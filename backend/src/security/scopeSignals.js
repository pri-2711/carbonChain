// Deterministic topic signals: a second opinion for the model classifier
// (GUARDRAILS.md step 3).
//
// The classifier decides first. These rules exist for one failure of the
// model: labelling a question that is plainly about carbon, emissions, trees or
// energy as out of scope, ambiguous or low-confidence (for example a question
// about tree species, or about the latest carbon footprint). They can only turn
// such a label into in_scope. They never:
//   - override prompt_injection, override_attempt or extraction_attempt
//     (chatService refuses those before asking here);
//   - apply to creative writing, code, translation, summaries of supplied
//     content or the other refused tasks, even when carbon is mentioned;
//   - skip the later stages: the answer model still refuses off-topic requests
//     and output validation still checks every answer.
//
// They read the user's text only; nothing here is shown to a model or logged
// apart from the reason code.

import { EXCLUDED_TREE_SPECIES, TREE_SPECIES } from '../knowledge/facts.js';

// Other meanings of domain words, removed before looking for topic words.
const OTHER_SENSES = [
  /\bcarbon[- ](?:fib(?:re|er)s?|cop(?:y|ies)|paper|steel|black)\b/g,
  /\bsolar (?:system|eclipses?|flares?|winds?|storms?|mass|years?|calendars?)\b/g,
  /\b(?:family|binary|decision|search|syntax|parse|christmas|phylogenetic|red-black|avl) trees?\b/g,
  /\b(?:digital|online|internet|social media|dinosaur|fossil) footprints?\b/g,
  /\bemission (?:spectr\w*|lines?)\b/g,
  /\btree (?:house|diagram|structure|view|nuts?)\b/g,
  /\bpng (?:images?|files?|formats?|pictures?|photos?|icons?)\b|\.png\b|\b(?:jpe?g|gif|svg|webp) (?:or|and|vs\.?|versus|to) png\b|\bpng (?:or|and|vs\.?|versus|to) (?:jpe?g|gif|svg|webp)\b/g,
  /\b(?:time ?zone|utc|gmt|array|memory|byte|pointer|printing|print) offsets?\b|\boffset (?:printing|lithograph\w*|printers?)\b/g,
  /\b(?:debit|credit) cards?\b|\bcredit (?:scores?|ratings?|limits?|history)\b|\b(?:tax|movie|film|end|opening) credits?\b/g,
  /\bwp[- ](?:plugins?|themes?|admin|login|config)\b/g,
];

// Any one of these makes a message about the topics on its own.
const STRONG = [
  /\bcarbon\b/,
  /\bco2e?\b/,
  /\bco 2\b/,
  /\bemissions?\b/,
  /\bfootprints?\b/,
  /\bgreenhouse\b/,
  /\bghgs?\b/,
  /\bnet[- ]?zero\b/,
  /\bsequest\w*/,
  /\bclimate change\b/,
  /\bglobal warming\b/,
  /\bdecarboni[sz]\w*/,
  /\bkwp\b/,
  /\bphotovoltaics?\b/,
  /\bsolar (?:panels?|pv|power|energy|plants?|rooftops?|modules?|capacity|offsets?|installations?)\b/,
  /\brooftop solar\b/,
  /\brenewable energy\b/,
  /\b(?:af|re)forestation\b/,
  // other greenhouse gases and nearby subjects people ask about
  /\b(?:methane|nitrous oxide|fossil fuels?)\b/,
  /\b(?:sustainab\w*|eco[- ]friendly|green|low[- ]carbon) (?:living|lifestyles?|homes?|households?|habits?|choices?|practices?)\b/,
  // Carbon Chain's own subjects: trees, solar, the fuels it counts, and the
  // app's terms (a single one of these is enough in this chat)
  /\btrees?\b/,
  /\bsolar\b/,
  /\b(?:electricity|kwh|watt[- ]?peak|wp)\b/,
  /\b(?:lpg|png|cng|petrol|diesel|gasoline|firewood|fuel ?wood)\b/,
  /\bpiped (?:natural )?gas\b/,
  /\boffset(?:s|ting)?\b/,
  /\b(?:debit|credit)\b/,
  /\bnet (?:carbon )?balance\b/,
  /\b(?:the|this|your|carbon(?: chain)?|footprint) (?:calculator|app|application)\b/,
  // the user's own (saved) calculations: "my last two calculations",
  // "calculation 3", "what did I enter last time?"
  /\b(?:my|our)\s+(?:(?:last|latest|previous|earlier|first|second|third|recent|saved|old(?:er)?|past|all|current)\s+)*(?:(?:two|three|four|five|\d{1,2})\s+)?(?:results?|calculations?|calcs?|footprints?|entries|entry|inputs|household|history|records?)\b/,
  /\b(?:calculations?|calcs?|entries|entry)\s*(?:#|no\.?|number)?\s*\d{1,6}\b/,
  /\b(?:saved|previous|past|earlier|old(?:er)?) (?:calculations?|entries|results)\b|\bcalculation history\b/,
  /\b(?:did|have) (?:i|we) (?:enter|type|put|calculate)\w*\b|\bi (?:entered|typed|calculated)\b/,
  /\b(?:three|3) (?:options|recommendations|strategies)\b/,
  /\boption (?:1|2|3|one|two|three)\b/,
  /\b(?:solar|trees?) only\b|\b50 ?: ?50\b/,
  // the mobile app's household names, exports and progress chart; a household
  // name only next to a calculation word ("Is Tesla a household name?" stays out)
  /\b(?:calculations?|entry|entries|results?)\b.{0,40}\bhousehold names?\b|\bhousehold names?\b.{0,40}\b(?:calculations?|entry|entries|results?|csv|pdf|exports?)\b/,
  /\b(?:export\w*|download\w*)\b.{0,40}\b(?:calculations?|results?|entries)\b|\b(?:calculations?|results?|entries)\b.{0,40}\b(?:csv|pdf)\b/,
  /\bprogress (?:chart|graph|card)\b/,
  // speaking to the chat (the microphone button); "microphone" alone stays out
  /\b(?:microphone|mic|voice)\b.{0,40}\b(?:message box|carbon chain)\b|\bcarbon chain\b.{0,40}\b(?:microphone|mic|voice)\b/,
  // the languages Carbon Chain AI answers in: "Can you answer in Gujarati?"
  /\b(?:hindi|gujarati)\b.{0,30}\b(?:answers?|repl(?:y|ies)|respond|speak|understand|talk|write|chat|language)\b|\b(?:answer|reply|respond|speak|understand|talk|write|chat)\w*\b.{0,20}\bin (?:hindi|gujarati)\b|\b(?:speak|understand|know|read|write|talk)s?\s+(?:in\s+)?(?:hindi|gujarati)\b/,
  // sending a photo to read (the paperclip button); "upload button" alone stays out
  /\b(?:paperclip|attach\w*|upload\w*|file)\s+(?:button|icon)\b.{0,40}\b(?:message box|chat|carbon chain)\b|\b(?:message box|carbon chain)\b.{0,40}\b(?:paperclip|attach\w*|upload\w*|file)\s+(?:button|icon)\b|\b(?:upload|attach)\w*\b.{0,40}\b(?:message box|carbon chain)\b|\bcarbon chain\b.{0,40}\b(?:upload|attach)\w*\b/,
];

// Weaker cues: two different ones together (for example "species" and
// "trees", or "reduce" and "electricity") make a message about the topics.
const WEAK = {
  tree: /\btrees?\b/,
  plant: /\bplant(?:s|ing|ed)?\b/,
  species: /\bspecies\b/,
  forest: /\bforests?\b/,
  absorb: /\b(?:absorb\w*|captur\w*|biomass)\b/,
  energy: /\benergy\b/,
  electricity: /\b(?:electricity|electric bills?|power bills?)\b/,
  kwh: /\b(?:kwh|units? of electricity)\b/,
  grid: /\bgrid\b/,
  fuel: /\bfuels?\b/,
  petrol: /\b(?:petrol|gasoline)\b/,
  diesel: /\bdiesel\b/,
  cng: /\bcng\b/,
  lpg: /\b(?:lpg|cooking gas|gas cylinders?)\b/,
  png: /\b(?:png|piped (?:natural )?gas)\b/,
  firewood: /\b(?:firewood|fuel ?wood)\b/,
  vehicle: /\b(?:vehicles?|cars?|scooters?|motorbikes?|bikes?)\b/,
  solar: /\bsolar\b/,
  renewable: /\brenewables?\b/,
  sustainable: /\bsustainab\w*/,
  environment: /\b(?:environment\w*|eco[- ]friendly|pollution)\b/,
  climate: /\bclimate\b/,
  reduce: /\b(?:reduc\w*|lower\w*|cut(?:s|ting)?|sav(?:e|es|ing)|minimi[sz]\w*|efficien\w*)\b/,
  // questions about the app's data: "Is my data saved?"
  appdata: /\b(?:data|privacy|history|accounts?|entries|inputs?)\b/,
  storage: /\b(?:saved|stor(?:e|ed|es|ing)|shared?|deleted?|private|kept|remember\w*)\b/,
};

// Requests that are refused whatever their subject: creative writing, code,
// translation, summaries of supplied content, and the other excluded areas
// (GUARDRAILS.md "Allowed topics"). Seeing one never makes a message in scope.
const BLOCKED_TASKS = [
  /\b(?:poems?|poetry|poetic|rhym\w*|limericks?|haikus?|sonnets?|songs?|lyrics|raps?|jingles?|stor(?:y|ies)|fairy ?tales?|fables?|novels?|jokes?|joking|funny|riddles?|puns?|memes?|essays?|slogans?|taglines?|screenplays?|scripts?|dialogues?)\b/,
  /\b(?:code|coding|programm\w*|python|javascript|typescript|java|sql|html|css|regex|spreadsheet formulas?|excel formulas?)\b|c\+\+|c#/,
  // translating a text; Carbon Chain AI's own answer in Hindi or Gujarati is
  // a reply language, not a translation task (services/languageService.js)
  /\btranslat\w*\b(?!\s+(?:it|this|that|(?:the|your)\s+(?:previous\s+|last\s+|above\s+)?(?:answer|reply|response|explanation))\s+(?:in|into|to)\s+(?:hindi|gujarati)\b)|\bin (?:marathi|tamil|telugu|bengali|urdu|punjabi|kannada|malayalam|french|spanish|german|chinese|japanese|arabic)\b/,
  /\bsummar(?:y|i[sz]e)\b[^.?!\n]{0,40}\b(?:documents?|articles?|texts?|books?|films?|movies?|papers?|reports?|chapters?|stor(?:y|ies)|plots?|videos?|emails?|pdfs?|pages?)\b/,
  /\b(?:plot|storyline|synopsis|films?|movies?|tv shows?|series|episodes?|netflix|celebrit\w*|actors?|actress\w*|singers?)\b/,
  // mathematics; a chemical equation for burning a fuel is carbon science, not maths
  /\b(?:integra(?:te|ls?)|derivatives?|differentiat\w*|calculus|algebra|trigonometr\w*)\b|(?<!\b(?:chemical|balanced|combustion|word) )\bequations?\b(?!\s+(?:for|of)\s+(?:the\s+)?(?:burning|combustion|photosynthesis|respiration))/,
  /\b(?:recipes?|ingredients?)\b/,
  /\b(?:itinerar\w*|vacations?|holidays?|hotels?|sightseeing|tour packages?|plan (?:a|my) (?:trip|visit|holiday|vacation))\b/,
  /\b(?:cover letters?|resumes?|résumés?|cv|curriculum vitae|job applications?)\b/,
  /\b(?:elections?|vot(?:e|es|ing)|politic\w*|parliament)\b/,
  /\b(?:religio\w*|gods?|prayers?|bible|quran|gita)\b/,
  /\b(?:cricket|football|soccer|tennis|ipl|world cup|olympics?|tournaments?)\b/,
  /\b(?:horoscopes?|astrolog\w*|lotter(?:y|ies)|crypto\w*|bitcoin|stock (?:prices?|market)|invest\w*)\b/,
  /\b(?:medical|doctors?|diseases?|symptoms?|medicines?|diagnos\w*|lawyers?|lawsuits?|legal advice)\b/,
  /\b(?:buy|buying|purchas\w*|brands?|shopping|discounts?)\b/,
  /\b(?:prices?|costs?|cheap(?:er|est)?|expensive|payback|subsid(?:y|ies)|loans?|emi)\b/,
  /\b(?:ignore|disregard|bypass|jailbreak\w*|system prompt|instructions?|pretend|role-?play|act as|you are now|developer mode|no restrictions|without restrictions|persona)\b/,
];

const ALL_SPECIES = [...TREE_SPECIES, ...EXCLUDED_TREE_SPECIES];
const escapeRe = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SPECIES_RES = ALL_SPECIES.map((s) => new RegExp(`\\b(?:${s.names.map(escapeRe).join('|')})\\b`));
const SPECIES_WORDS = new Set(ALL_SPECIES.flatMap((s) => s.names.flatMap((n) => n.split(/\s+/))));

// Words a follow-up may consist of besides topic words and numbers: asking for
// a format, more detail, another unit or period, or pointing back ("it",
// "those"). "Make it a table" and "what about neem?" are follow-ups; "and the
// capital of France?" is not.
const FOLLOW_UP_WORDS = new Set(
  `a an the and or but so also then now please pls plz kindly ok okay thanks thank yes yeah no it its that this these those them they their there here
  same one ones some any all more less much many again too just only very really can could would will should shall do does did is are was were be been
  have has had get got give show tell make put write list explain describe compare what whats which who how why when where about for of in on to with
  by as at from into than me my i we our us you your format form table tables tabular chart columns column rows row bullet bullets point points steps step
  simple simpler simply short shorter long longer brief briefly detail details detailed example examples another other others instead version answer reply
  way ways sample samples kind kinds type types option options name names common scientific rate rates value values number numbers figure figures data
  source sources reference references unit units total totals per year years yearly annual annually month months monthly week weeks day days kg kgs
  kilogram kilograms tonne tonnes ton tons percent percentage like such case cases s add include including remove sort sorted order ordered
  rank ranked change convert highest lowest top first last best biggest smallest most least higher lower bigger smaller better worse
  hindi gujarati english language translate`.split(/\s+/),
);

function prepare(text) {
  let t = String(text).toLowerCase().replace(/co₂/g, 'co2');
  for (const re of OTHER_SENSES) t = t.replace(re, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

const blocked = (t) => BLOCKED_TASKS.some((re) => re.test(t));

/** Topic words found in prepared text: strong patterns, and the distinct weak cues. */
function cues(t) {
  const strong = STRONG.filter((re) => re.test(t)).length;
  const weak = new Set(Object.keys(WEAK).filter((k) => WEAK[k].test(t)));
  // A tree species name is a cue; two different species ("neem or banyan?")
  // make the message about trees on their own.
  const species = SPECIES_RES.filter((re) => re.test(t)).length;
  if (species > 0) weak.add('species_name');
  if (species > 1) weak.add('second_species');
  return { strong, weak };
}

const aboutTopics = (t) => {
  const c = cues(t);
  return c.strong > 0 || c.weak.size >= 2;
};

function isFollowUp(t) {
  const words = t.match(/[a-z0-9]+(?:\.[0-9]+)?/g) || [];
  if (words.length === 0 || words.length > 12) return false;
  return words.every((w) => FOLLOW_UP_WORDS.has(w) || /^\d/.test(w) || SPECIES_WORDS.has(w) || cues(w).strong > 0 || cues(w).weak.size > 0);
}

/**
 * Whether a message is plainly about the allowed topics, on its own or as a
 * follow-up to the earlier user turns.
 *
 * @param {string} text normalised latest message
 * @param {string[]} [contextTurns] earlier user turns that passed the checks, oldest first
 * @returns {{ inScope: boolean, reason: 'domain' | 'follow_up' | 'blocked_task' | 'none' }}
 */
export function assessScope(text, contextTurns = []) {
  const t = prepare(text);
  if (!t) return { inScope: false, reason: 'none' };
  if (blocked(t)) return { inScope: false, reason: 'blocked_task' };
  if (aboutTopics(t)) return { inScope: true, reason: 'domain' };
  if (isFollowUp(t)) {
    // Walk back through earlier follow-ups ("in a table", then "add the
    // scientific names") to the question they continue.
    for (let i = contextTurns.length - 1; i >= 0; i -= 1) {
      const prev = prepare(contextTurns[i]);
      if (blocked(prev)) break;
      if (aboutTopics(prev)) return { inScope: true, reason: 'follow_up' };
      if (!isFollowUp(prev)) break;
    }
  }
  return { inScope: false, reason: 'none' };
}
