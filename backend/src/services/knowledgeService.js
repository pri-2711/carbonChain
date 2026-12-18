// Retrieval over the approved knowledge (RAG, GUARDRAILS.md "Approved Carbon
// Chain knowledge"). Simple BM25 keyword scoring: the corpus is a few dozen
// short sections, so a vector database would add nothing.
//
// The emission factor table is always included, so every answer is grounded
// in the approved values even when the question matches nothing else.

import { loadApprovedKnowledge } from '../knowledge/index.js';

const STOP = new Set(
  'a an and are as at be by can do does for from how i if in is it its me my of on or so that the this to was what when where which who why will with would you your our we us into than then there their them they about'.split(
    ' ',
  ),
);

// Everyday words mapped to the terms the approved documents use.
const SYNONYMS = {
  cooking: ['lpg', 'png', 'firewood', 'kitchen', 'cooking'],
  cook: ['lpg', 'png', 'firewood', 'kitchen'],
  kitchen: ['lpg', 'png', 'firewood'],
  gas: ['lpg', 'png', 'cng'],
  stove: ['lpg', 'png', 'firewood', 'kitchen'],
  wood: ['firewood'],
  car: ['petrol', 'diesel', 'cng', 'vehicle'],
  bike: ['petrol', 'vehicle'],
  vehicle: ['petrol', 'diesel', 'cng'],
  drive: ['petrol', 'diesel', 'cng', 'vehicle'],
  fuel: ['petrol', 'diesel', 'cng', 'lpg', 'png', 'firewood'],
  electricity: ['kwh', 'grid', 'electricity'],
  power: ['kwh', 'grid', 'electricity'],
  bill: ['kwh', 'electricity', 'bills'],
  energy: ['kwh', 'solar', 'electricity'],
  solar: ['solar', 'kwp', 'panels', 'offset'],
  panel: ['solar', 'panels', 'kwp', 'wp'],
  panels: ['solar', 'kwp', 'wp'],
  pv: ['solar', 'kwp'],
  tree: ['trees', 'established', 'sequestration'],
  trees: ['tree', 'established', 'sequestration'],
  plant: ['trees', 'seedlings', 'plants', 'species'],
  plants: ['trees', 'species', 'planting'],
  planting: ['plants', 'species', 'trees'],
  sequestration: ['trees', 'established'],
  absorb: ['trees', 'sequestration', 'species'],
  absorbs: ['trees', 'sequestration', 'species'],
  best: ['species', 'highest'],
  sample: ['species', 'examples'],
  examples: ['species', 'example'],
  // the science of carbon and greenhouse gases (14-carbon-science.md); the
  // tokenizer splits on hyphens, so "carbon-14" is "carbon" + "14"
  atomic: ['element', 'atomic', 'isotopes'],
  element: ['element', 'atomic', 'isotopes'],
  proton: ['atomic', 'element'],
  protons: ['atomic', 'element'],
  electrons: ['atomic', 'element'],
  isotope: ['isotopes', 'radiocarbon', 'dating'],
  isotopes: ['radiocarbon', 'dating', 'element'],
  dating: ['radiocarbon', 'half', 'decays'],
  radiocarbon: ['dating', 'half', 'decays'],
  diamond: ['allotropes', 'graphite', 'element'],
  graphite: ['allotropes', 'diamond', 'element'],
  allotrope: ['allotropes', 'diamond', 'graphite'],
  allotropes: ['diamond', 'graphite', 'element'],
  molar: ['molecular', 'weight', 'nist'],
  molecular: ['molecular', 'weight', 'nist'],
  formula: ['molecular', 'equation', 'ch4'],
  equation: ['ch4', 'burns', 'equation'],
  combustion: ['burns', 'burning', 'equation'],
  methane: ['methane', 'ch4', 'gwp', 'warming'],
  ch4: ['methane', 'gwp'],
  nitrous: ['n2o', 'gwp', 'warming'],
  n2o: ['nitrous', 'gwp'],
  gwp: ['gwp', 'warming', 'potential'],
  potent: ['gwp', 'warming', 'potential'],
  greenhouse: ['greenhouse', 'infrared', 'warming'],
  photosynthesis: ['cycle', 'photosynthesis', 'sink'],
  cycle: ['cycle', 'photosynthesis', 'oceans'],
  // tree species named in the approved knowledge, and others users may ask about
  neem: ['species'],
  banyan: ['species'],
  mango: ['species'],
  rain: ['species'],
  raintree: ['species'],
  copperpod: ['species'],
  babul: ['species'],
  vilayati: ['species'],
  prosopis: ['species'],
  peltophorum: ['species'],
  samanea: ['species'],
  ficus: ['species'],
  azadirachta: ['species'],
  mangifera: ['species'],
  palm: ['species', 'offered'],
  ashoka: ['species', 'offered'],
  almond: ['species', 'offered'],
  peepal: ['species', 'offered'],
  teak: ['species', 'offered'],
  // published statistics and the user's own latest result
  latest: ['latest', 'statistics', 'result', 'session'],
  current: ['latest', 'statistics', 'result'],
  recent: ['latest', 'statistics'],
  today: ['latest', 'statistics'],
  trend: ['trend', 'statistics', 'global'],
  trends: ['trend', 'statistics', 'global'],
  global: ['global', 'statistics', 'world'],
  world: ['world', 'global', 'statistics'],
  india: ['india', 'statistics'],
  indian: ['india', 'statistics'],
  national: ['india', 'statistics', 'global'],
  country: ['india', 'statistics'],
  average: ['average', 'person', 'statistics'],
  capita: ['person', 'statistics'],
  person: ['person', 'statistics'],
  people: ['person', 'statistics'],
  statistics: ['statistics', 'global', 'published'],
  stats: ['statistics', 'global', 'published'],
  figures: ['statistics', 'published'],
  // the user's saved calculations (mobile app)
  saved: ['saved', 'calculations', 'phone'],
  save: ['saved', 'calculations', 'phone'],
  stored: ['saved', 'phone', 'stored'],
  enter: ['entries', 'saved', 'calculations'],
  last: ['saved', 'calculations', 'latest'],
  history: ['saved', 'calculations'],
  previous: ['saved', 'calculations'],
  entries: ['saved', 'calculations', 'entries'],
  entered: ['saved', 'calculations', 'entries'],
  compare: ['saved', 'calculations'],
  delete: ['saved', 'delete'],
  result: ['results', 'latest', 'session'],
  results: ['result', 'latest', 'session'],
  offset: ['solar', 'trees', 'sequestration', 'offset'],
  net: ['balance', 'e_net', 'debit'],
  zero: ['strategies', 'recommendations', 'debit'],
  recommendation: ['strategies', 'recommendations', 'solar', 'trees'],
  recommendations: ['strategies', 'solar', 'trees'],
  strategy: ['recommendations', 'strategies'],
  strategies: ['recommendations'],
  options: ['recommendations', 'strategies'],
  reduce: ['reducing', 'avoids', 'lower'],
  lower: ['reducing', 'avoids'],
  footprint: ['carbon', 'emissions', 'gross'],
  calculate: ['formula', 'calculation', 'calculator'],
  calculation: ['formula', 'calculator'],
  app: ['calculator', 'steps', 'apps'],
  use: ['calculator', 'steps', 'apps'],
  certified: ['estimates', 'certified', 'measured'],
  measured: ['estimates', 'certified'],
  accurate: ['estimates', 'certified'],
  cost: ['costs', 'prices', 'limitations'],
  price: ['costs', 'prices'],
  money: ['costs', 'prices'],
  species: ['species', 'genus', 'trees', 'scientific', 'absorb', 'rate'],
  oxygen: ['oxygen', 'species'],
  seedling: ['seedlings', 'established'],
  dbh: ['dbh', 'height', 'diameter'],
  height: ['height', 'dbh'],
  gross: ['e_total', 'gross'],
  balance: ['e_net', 'net'],
  blank: ['blank', 'zero', 'invalid'],
};

export function tokenize(text) {
  return (String(text).toLowerCase().match(/[a-z_][a-z0-9_]*|\d+(?:\.\d+)?/g) || []).filter((t) => !STOP.has(t));
}

function stem(t) {
  if (t.length > 4 && t.endsWith('ies')) return `${t.slice(0, -3)}y`;
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

export function createKnowledgeService({ chunks = loadApprovedKnowledge(), topK = 3, maxChars = 5000 } = {}) {
  const docs = chunks.map((c) => {
    const terms = tokenize(`${c.title} ${c.title} ${c.text}`).map(stem);
    const tf = new Map();
    for (const t of terms) tf.set(t, (tf.get(t) || 0) + 1);
    return { chunk: c, tf, len: terms.length };
  });
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / Math.max(docs.length, 1);
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  const N = docs.length;
  const idf = (t) => Math.log(1 + (N - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5));
  const core = chunks.find((c) => c.file.startsWith('02-emission-factors') && c.title.includes('seven'));

  function queryWeights(message, contextTurns) {
    const weights = new Map();
    const add = (tokens, w) => {
      for (const raw of tokens) {
        for (const t of [raw, ...(SYNONYMS[raw] || [])].map(stem)) weights.set(t, Math.max(weights.get(t) || 0, w));
      }
    };
    add(tokenize(message), 1);
    contextTurns.slice(-2).forEach((turn) => add(tokenize(turn), 0.5));
    return weights;
  }

  /**
   * @param {string} message the latest (normalised) user message
   * @param {string[]} [contextTurns] earlier user turns, oldest first
   */
  function retrieve(message, contextTurns = []) {
    const q = queryWeights(message, contextTurns);
    const k1 = 1.2;
    const b = 0.75;
    const scored = docs
      .map((d) => {
        let score = 0;
        for (const [t, w] of q) {
          const f = d.tf.get(t);
          if (!f) continue;
          score += w * idf(t) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avgLen)));
        }
        return { chunk: d.chunk, score };
      })
      .filter((s) => s.score > 0)
      .sort((a, b2) => b2.score - a.score);

    const picked = [];
    if (core) picked.push(core);
    let size = core ? core.text.length : 0;
    for (const { chunk } of scored) {
      if (picked.length >= topK + 1) break;
      if (picked.includes(chunk)) continue;
      if (size + chunk.text.length > maxChars) continue;
      picked.push(chunk);
      size += chunk.text.length;
    }
    return picked;
  }

  return { retrieve, size: chunks.length, chunks };
}

/** Formats retrieved sections for a prompt. */
export function formatReference(chunks) {
  return chunks.map((c) => `[${c.title}]\n${c.text}`).join('\n\n');
}
