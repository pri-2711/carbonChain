// Reads fields out of the text of an electricity bill. Pure functions: no I/O.
// Units are taken only from text that states units. They are never worked out from money.

const NUMBER = String.raw`(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)`;
const toNumber = (text) => Number(text.replace(/,/g, ""));

const UNIT_LABEL = /(units?\s*consumed|consumed\s*units?|units?\s*consumption|total\s*consumption|net\s*consumption|consumption\s*\(?\s*(?:kwh|units?)\s*\)?|billed\s*units?|units?\s*billed|total\s*units?)/i;
// Lines about something other than this bill's consumption.
const NOT_CONSUMPTION = /(average|avg\b|previous|last\s*year|history|contract|sanction|demand|connected\s*load|per\s*unit|rate|slab|free\s*units?)/i;

// The number printed after a label: same line, or alone on the next line (table layouts).
function numberAfter(line, label, next) {
  const rest = line.slice(line.search(label)).replace(label, "").replace(/\(\s*(?:in\s*)?(?:kwh|units?)\s*\)/i, "");
  const same = rest.match(new RegExp(String.raw`^[^\d₹]{0,30}?${NUMBER}(?![\d/-])`));
  if (same) return toNumber(same[1]);
  const alone = /\d/.test(rest) ? null : next?.match(new RegExp(String.raw`^${NUMBER}(?:\s*(?:kwh|units?))?$`, "i"));
  return alone ? toNumber(alone[1]) : null;
}

function findUnits(lines) {
  const found = [];
  lines.forEach((line, i) => {
    if (!UNIT_LABEL.test(line) || NOT_CONSUMPTION.test(line)) return;
    const value = numberAfter(line, UNIT_LABEL, lines[i + 1]);
    if (value !== null) found.push({ value, line, labelled: true });
  });
  if (found.length) return found;
  // Fallback: a number directly followed by "kWh", away from rates and money.
  for (const line of lines) {
    if (NOT_CONSUMPTION.test(line) || /₹|\brs\.?|\/\s*kwh|\bper\b/i.test(line)) continue;
    const m = line.match(new RegExp(String.raw`(?<![\d./-])${NUMBER}\s*kwh\b`, "i"));
    if (m) found.push({ value: toNumber(m[1]), line, labelled: false });
  }
  return found;
}

const AMOUNT_LABELS = [
  /net\s*(?:amount\s*)?payable(?:\s*amount)?/i,
  /(?:total\s*)?amount\s*payable|payable\s*amount/i,
  /total\s*amount(?:\s*due)?|amount\s*due/i,
  /(?:net\s*)?bill\s*amount/i,
];

function findAmount(lines) {
  for (const label of AMOUNT_LABELS) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!label.test(line) || /after\s*due|if\s*paid/i.test(line)) continue;
      const rest = line.slice(line.search(label)).replace(label, "");
      const m = rest.match(new RegExp(String.raw`^[^\d]{0,30}?${NUMBER}(?![\d/-])`))
        ?? (/\d/.test(rest) ? null : lines[i + 1]?.match(new RegExp(String.raw`^[^\d]{0,6}${NUMBER}$`)));
      if (m) return { value: toNumber(m[1]), line };
    }
  }
  return null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = /\b(\d{1,2})[-/. ](\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/. ](\d{4}|\d{2})\b/gi;

// Indian bills write day first. Returns YYYY-MM-DD, or null for an impossible date.
function isoDate([, d, m, y]) {
  const month = /\d/.test(m) ? Number(m) : MONTHS.indexOf(m.toLowerCase()) + 1;
  const year = y.length === 2 ? 2000 + Number(y) : Number(y);
  const date = new Date(Date.UTC(year, month - 1, Number(d)));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== Number(d)) return null;
  return date.toISOString().slice(0, 10);
}

function findPeriod(lines) {
  for (const line of lines) {
    if (!/period|from|billing\s*(?:month|cycle)/i.test(line)) continue;
    const dates = [...line.matchAll(DATE)].map(isoDate).filter(Boolean);
    if (dates.length >= 2 && dates[1] > dates[0]) {
      const days = Math.round((Date.parse(dates[1]) - Date.parse(dates[0])) / 86400000) + 1;
      return { start: dates[0], end: dates[1], days, line };
    }
  }
  return null;
}

function findTariff(lines) {
  for (const line of lines) {
    const m = line.match(/\btariff(?:\s*(?:category|code|type|schedule))?\b\s*[:\-–]?\s*([A-Z0-9][A-Za-z0-9 \-/().]{0,30})/i);
    if (m && !/^(order|rate|charges?)\b/i.test(m[1])) return { value: m[1].trim(), line };
  }
  return null;
}

export function parseBill(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const units = findUnits(lines);
  const distinct = [...new Set(units.map((u) => u.value))];
  const unitsKwh = distinct.length === 1 ? { value: distinct[0], line: units[0].line } : null;
  const period = findPeriod(lines);

  const warnings = [];
  if (!units.length) warnings.push("units_not_found");
  if (distinct.length > 1) warnings.push("units_ambiguous");
  if (unitsKwh && !units[0].labelled) warnings.push("units_unlabelled");
  if (!period) warnings.push("period_not_found");
  else if (period.days < 46) warnings.push("one_month_bill");
  else if (period.days > 75) warnings.push("long_period");

  return {
    fields: {
      unitsKwh,
      period,
      amountPayable: findAmount(lines),
      tariff: findTariff(lines),
    },
    unitCandidates: distinct.length > 1 ? units.map(({ value, line }) => ({ value, line })) : [],
    warnings,
  };
}
