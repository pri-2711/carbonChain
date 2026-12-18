// The user's saved calculations, as the answer model and the reviewer see
// them (<user_calculations>). The mobile app sends them with each message
// (API_CONTRACT.md, `calculations`); they were validated as numbers, fixed keys
// and a date, so nothing in them is text a model could take as an instruction.
//
// Up to DETAIL_ALL calculations are shown in full. Beyond that every
// calculation gets one summary line, and full details are kept for the latest
// ones, any the question names (by number, as first or oldest, or by date) and,
// for a comparison or a list, the most recent DETAIL_MAX. This keeps the
// prompt short on a free model plan.

export const DETAIL_ALL = 10;
export const DETAIL_LATEST = 3;
export const DETAIL_MAX = 10;

const ENTRY_LABELS = [
  ['kwh', 'grid electricity', 'kWh'],
  ['lpg', 'LPG', 'kg'],
  ['png', 'piped natural gas (PNG)', 'SCM'],
  ['wood', 'firewood', 'kg'],
  ['petrol', 'petrol', 'litres'],
  ['diesel', 'diesel', 'litres'],
  ['cng', 'CNG', 'kg'],
  ['panels', 'existing solar panels', 'panels'],
  ['wp', 'rating of one panel', 'Wp'],
  ['kwp', 'total solar capacity', 'kWp'],
  ['trees', 'existing trees', 'trees'],
  ['height', 'average tree height (recorded, not used in the calculation)', 'cm'],
  ['dbh', 'average trunk diameter, DBH (recorded, not used in the calculation)', 'cm'],
];
const SOURCE_LABELS = [
  ['kwh', 'electricity'],
  ['lpg', 'LPG'],
  ['png', 'PNG'],
  ['wood', 'firewood'],
  ['petrol', 'petrol'],
  ['diesel', 'diesel'],
  ['cng', 'CNG'],
];
const STATUS_TEXT = {
  debit: 'carbon debit remaining',
  'net-negative': 'net-negative balance (offsets are larger than emissions)',
  'net-zero': 'Net Zero balance',
  'zero-reported': 'zero emissions reported',
  'no-consumption': 'no consumption entered (only solar or trees)',
  none: 'nothing entered',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_RE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

const kg = (n) => Number(n).toFixed(2);

// The apps show a net balance below zero as 0, with the extra offset apart
// (owner's request, 15 December 2026), so the reply says it the same way.
const netText = (net) =>
  net < 0 ? `net 0.00 kg CO2e shown (offsets are ${kg(-net)} kg CO2e larger than emissions)` : `net ${kg(net)} kg CO2e`;
const plain = (n) => String(Number(n));

// The mobile app shows the two solar options only for a household with solar
// panels or solar details (owner's request, 15 December 2026), so the reply
// describes the options the user sees. The calculation still has all three.
const hasSolar = (c) =>
  Number(c.result.solarCapacityKwp) > 0 ||
  Number(c.result.options?.solarOnly?.panelWp) > 0 ||
  ['panels', 'wp', 'kwp'].some((k) => Number(c.entries[k]) > 0);

/** The saved local time as written on the phone: "13 Dec 2026, 14:05". */
export function savedAtText(savedAt) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(savedAt);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}, ${m[4]}:${m[5]}` : savedAt;
}

function savedDay(savedAt) {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(savedAt);
  return m ? { month: Number(m[1]), day: Number(m[2]) } : null;
}

export function summaryLine(c) {
  const r = c.result;
  const net = r.net === null ? 'no net balance' : netText(r.net);
  return `Calculation ${c.number} (${savedAtText(c.savedAt)}): gross ${kg(r.gross)}, offsets ${kg(r.sequestration.total)}, ${net}; ${STATUS_TEXT[r.status]}`;
}

export function detailBlock(c) {
  const r = c.result;
  const entries = ENTRY_LABELS.filter(([k]) => c.entries[k] !== undefined).map(([k, label, unit]) =>
    unit === 'trees' || unit === 'panels' ? `${label} ${plain(c.entries[k])}` : `${label} ${plain(c.entries[k])} ${unit}`,
  );
  const sources = SOURCE_LABELS.filter(([k]) => (r.emissions[k] ?? 0) !== 0).map(([k, label]) => `${label} ${kg(r.emissions[k])}`);
  const lines = [
    `Calculation ${c.number}, saved ${savedAtText(c.savedAt)}:`,
    `- Entries: ${entries.length ? entries.join('; ') : 'none'}`,
    `- Gross emissions ${kg(r.gross)} kg CO2e${sources.length ? `: ${sources.join(', ')}` : ''}${sources.length < SOURCE_LABELS.length ? ' (other sources 0)' : ''}`,
    `- Offsets: solar ${kg(r.sequestration.solar)} (existing capacity ${plain(r.solarCapacityKwp)} kWp), trees ${kg(r.sequestration.trees)}, total ${kg(r.sequestration.total)} kg CO2e`,
    `- Balance: ${r.net === null ? 'no net balance' : netText(r.net)}, ${STATUS_TEXT[r.status]}`,
  ];
  const o = r.options;
  if (o && !hasSolar(c)) {
    lines.push(
      `- The option the app shows to cover the debit: Trees only ${o.treesOnly.trees} trees (${kg(o.treesOnly.sequestration)}). The solar options are shown only for a household with solar panels, and this one has none entered`,
    );
  } else if (o) {
    const panels = (n, wp) => (n === null || n === undefined ? '' : `, ${n} panels${wp ? ` of ${plain(wp)} Wp` : ''}`);
    lines.push(
      `- The three options to cover the debit: Solar only ${plain(o.solarOnly.requiredKwp)} kWp${panels(o.solarOnly.panels, o.solarOnly.panelWp)} (offset ${kg(o.solarOnly.offset)}); ` +
        `Trees only ${o.treesOnly.trees} trees (${kg(o.treesOnly.sequestration)}); ` +
        `Solar + trees 50:50 ${plain(o.combined.solarKwp)} kWp${panels(o.combined.panels, o.solarOnly.panelWp)} (${kg(o.combined.solarOffset)}) and ${o.combined.trees} trees (${kg(o.combined.treeSequestration)}), together ${kg(o.combined.offset)} kg CO2e`,
    );
  }
  return lines.join('\n');
}

/**
 * Which calculations to show in full: all of them when there are few;
 * otherwise the latest, the ones the question or its recent context names,
 * and the most recent DETAIL_MAX for a comparison or a list.
 */
export function selectDetailed(calculations, question, contextTurns = []) {
  if (calculations.length <= DETAIL_ALL) return new Set(calculations.map((c) => c.number));
  const text = [question, ...contextTurns.slice(-2)].join('\n').toLowerCase();
  const named = new Set();
  const numbers = new Set(calculations.map((c) => c.number));
  // "calculation 3", "entry #3", "calculations 3 and 5", "no. 7"
  for (const m of text.matchAll(/\b(?:calculations?|calcs?|entries|entry|results?|number|no\.?)\s*((?:#?\d{1,6}(?:\s*(?:,|and|&|or|vs\.?|versus|to)\s*)?)+)|#(\d{1,6})\b/g)) {
    for (const d of (m[1] || m[2]).match(/\d{1,6}/g) || []) if (numbers.has(Number(d))) named.add(Number(d));
  }
  if (/\b(?:first|oldest|earliest)\b/.test(text)) named.add(calculations[0].number);
  // dates: "13 December", "Dec 13"
  const dayMonth = [...text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RE})\\b`, 'g'))].map((m) => [Number(m[1]), m[2]]);
  const monthDay = [...text.matchAll(new RegExp(`\\b(${MONTH_RE})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'g'))].map((m) => [Number(m[2]), m[1]]);
  for (const [day, mon] of [...dayMonth, ...monthDay]) {
    const month = MONTHS.findIndex((x) => mon.startsWith(x.toLowerCase())) + 1;
    for (const c of calculations) {
      const d = savedDay(c.savedAt);
      if (d && d.day === day && d.month === month) named.add(c.number);
    }
  }
  const wanted = new Set([...calculations.slice(-DETAIL_LATEST).map((c) => c.number), ...named]);
  // a comparison or a list without naming which ones: the most recent ones
  if (
    named.size === 0 &&
    /\b(?:all|every|each|compare\w*|comparison|differences?|changed?|trend|history|over time|progress|list|improv\w*|better|worse|increase\w*|decrease\w*|lowest|highest|best|worst)\b/.test(text)
  ) {
    for (const c of calculations.slice(-DETAIL_MAX)) wanted.add(c.number);
  }
  return wanted;
}

/**
 * The <user_calculations> text. `calculations` is undefined when the client
 * did not send any (the web app, or an older mobile app).
 */
export function formatCalculations(calculations, question, contextTurns = []) {
  if (calculations === undefined) {
    return 'Not available: this app did not send saved calculations. The Carbon Chain web app does not save calculations; the mobile app saves each completed calculation on the phone.';
  }
  if (calculations.length === 0) {
    return 'None yet: no calculations are saved on this phone. The mobile app saves each completed calculation automatically.';
  }
  const sorted = [...calculations].sort((a, b) => a.number - b.number);
  const latest = sorted[sorted.length - 1];
  const detailed = selectDetailed(sorted, question, contextTurns);
  const head = [
    `${sorted.length} saved on the user's phone, numbered as the app numbers them; Calculation ${latest.number} is the latest. ` +
      'Entries are in each field\'s own unit; results are kg CO2e for the two-month period, as the app showed them.',
  ];
  const summaries = sorted.filter((c) => !detailed.has(c.number)).map(summaryLine);
  const details = sorted.filter((c) => detailed.has(c.number)).map(detailBlock);
  if (summaries.length) {
    head.push(
      `In brief only (their full entries were not included with this question; if the user wants one of them in full, ask them to name it by its number):\n${summaries.join('\n')}`,
    );
  }
  return [...head, ...details].join('\n\n');
}
