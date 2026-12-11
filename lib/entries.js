// The calculator's fields and the rules for what counts as "provided".
// All usage is for a two-month period. Blank fields become 0 at the review screen.

export const FIELDS = {
  kwh: { label: "Electricity consumption", short: "Consumption", unit: "kWh" },
  panels: { label: "Number of solar panels", short: "Panels", unit: "panels", whole: true },
  wp: { label: "Capacity of one panel", short: "Per panel", unit: "Wp",
    tip: "Watt-peak rating of a single panel, usually printed on the label behind it." },
  kwp: { label: "Total solar PV capacity", short: "Total capacity", unit: "kWp",
    tip: "Rated capacity of your whole system, from your installation certificate or net-metering papers. Leave it blank to work it out from the panels." },
  lpg: { label: "LPG", short: "LPG", unit: "kg", tip: "One domestic cylinder holds 14.2 kg." },
  png: { label: "PNG", short: "PNG", unit: "SCM" },
  wood: { label: "Firewood", short: "Firewood", unit: "kg" },
  petrol: { label: "Petrol", short: "Petrol", unit: "litres" },
  diesel: { label: "Diesel", short: "Diesel", unit: "litres" },
  cng: { label: "CNG", short: "CNG", unit: "kg" },
  trees: { label: "Existing tree count", short: "Trees", unit: "trees", whole: true },
  height: { label: "Average tree height", short: "Height", unit: "cm" },
  dbh: { label: "Average DBH", short: "DBH", unit: "cm",
    tip: "Diameter at Breast Height: trunk thickness measured about 130 cm above the ground. Wrap a tape around the trunk and divide by 3.14." },
};

export const STEPS = [
  { title: "Grid Electricity", icon: "bolt", intro: "How much electricity did your home use in two months?", fields: ["kwh"] },
  { title: "Solar Energy", icon: "sun", intro: "Tell us about solar you already have. Skip if none.", fields: ["panels", "wp", "kwp"] },
  { title: "Kitchen Usage", icon: "flame", intro: "Cooking fuel used in two months. Fill any combination.", fields: ["lpg", "png", "wood"] },
  { title: "Vehicle Usage", icon: "car", intro: "Fuel used by your household vehicles in two months.", fields: ["petrol", "diesel", "cng"] },
  { title: "Tree Count", icon: "tree", intro: "Trees you already have. Enter whatever you know.", fields: ["trees", "height", "dbh"] },
];

export function has(values, key) {
  const raw = values[key] ?? "";
  return raw !== "" && rejectReason(key, raw) === null && Number.isFinite(Number(raw));
}

// Returns null for acceptable text, otherwise why it cannot be counted.
export function rejectReason(key, text) {
  if (text.includes("-")) return "Negative values are not allowed.";
  if (FIELDS[key].whole) return /^\d*$/.test(text) ? null : "Enter a whole number.";
  return /^\d*\.?\d*$/.test(text) ? null : "Use digits only, with a dot for decimals.";
}

// Rounds for display only.
export const showNumber = (n) => String(Number(n.toFixed(3)));

// Total kWp from panel count and rating, or null if either is missing.
export function derivedKwp(values) {
  if (!has(values, "panels") || !has(values, "wp")) return null;
  return (Number(values.panels) * Number(values.wp)) / 1000;
}

// Replaces blanks with "0". Anything already typed, even if invalid, is kept.
export function fillBlanks(values) {
  return Object.fromEntries(Object.keys(FIELDS).map((k) => [k, values[k] || "0"]));
}

// A total of 0 counts as not entered, so a filled-in blank cannot hide the panels.
export function capacityKwp(values) {
  if (has(values, "kwp") && Number(values.kwp) > 0) return Number(values.kwp);
  return derivedKwp(values) ?? 0;
}

// The items that change the result. Height and DBH do not.
export function missingItems(values) {
  const solarKnown = has(values, "kwp") || derivedKwp(values) !== null
    || (has(values, "panels") && Number(values.panels) === 0);
  const items = [
    ["Electricity", has(values, "kwh")],
    ["Solar", solarKnown],
    ...["lpg", "png", "wood", "petrol", "diesel", "cng", "trees"].map((k) => [FIELDS[k].short, has(values, k)]),
  ];
  return items.filter(([, known]) => !known).map(([name]) => name);
}
