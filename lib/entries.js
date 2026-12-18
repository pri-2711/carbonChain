// The calculator's fields and the rules for what counts as "provided".
// All usage is for a two-month period. Blank fields become 0 at the review screen.

// Both can be overridden in .env.local; see .env.example.
const positive = (text, fallback) => (Number(text) > 0 ? Number(text) : fallback);
// kg of gas in one domestic cylinder (14.2 in the household data sheet).
export const LPG_CYLINDER_KG = positive(process.env.NEXT_PUBLIC_LPG_CYLINDER_KG, 14.2);
// Choices offered for the number of LPG cylinders.
export const LPG_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// Rating assumed for one solar panel when none is typed.
export const DEFAULT_PANEL_WP = positive(process.env.NEXT_PUBLIC_DEFAULT_PANEL_WP, 350);

// The calculator's "Capacity of one panel" starts at 3.5 kWp and is entered in kWp. DEFAULT_PANEL_WP above (in Wp)
// is still the rating the village and city workbook assumes.
export const DEFAULT_PANEL_KWP = 3.5;
// kWp -> Wp without floating-point noise (3.5 -> 3500).
export const kwpToWp = (kwp) => Number((Number(kwp) * 1000).toFixed(6));

// "helper" fields only feed an estimate; "default" is used when a field is left blank.
export const FIELDS = {
  kwh: { label: "Electricity consumption", short: "Consumption", unit: "kWh" },
  kwhSpend: { label: "Money spent on electricity", short: "Electricity spend", unit: "₹", helper: true },
  panels: { label: "Number of solar panels", short: "Panels", unit: "panels", whole: true },
  wp: { label: "Capacity of one panel", short: "Per panel", unit: "kWp", default: String(DEFAULT_PANEL_KWP),
    tip: "Watt-peak rating of a single panel, usually printed on the label behind it." },
  lpgCylinders: { label: "LPG cylinders used", short: "LPG", unit: "cylinders",
    tip: "Count domestic cylinders. Part of a cylinder can be entered, for example 0.5." },
  png: { label: "PNG", short: "PNG", unit: "SCM" },
  wood: { label: "Firewood", short: "Firewood", unit: "kg" },
  petrol: { label: "Petrol", short: "Petrol", unit: "litres" },
  petrolSpend: { label: "Money spent on petrol", short: "Petrol spend", unit: "₹", helper: true },
  petrolPrice: { label: "Current price of petrol per litre", short: "Petrol price", unit: "₹ per litre", helper: true },
  diesel: { label: "Diesel", short: "Diesel", unit: "litres" },
  dieselSpend: { label: "Money spent on diesel", short: "Diesel spend", unit: "₹", helper: true },
  dieselPrice: { label: "Current price of diesel per litre", short: "Diesel price", unit: "₹ per litre", helper: true },
  cng: { label: "CNG", short: "CNG", unit: "kg" },
  cngSpend: { label: "Money spent on CNG", short: "CNG spend", unit: "₹", helper: true },
  cngPrice: { label: "Current price of CNG per kg", short: "CNG price", unit: "₹ per kg", helper: true },
  trees: { label: "Existing tree count", short: "Trees", unit: "trees", whole: true },
};

// Vehicle fuels whose quantity can be estimated from money spent.
export const FUELS = {
  petrol: { spend: "petrolSpend", price: "petrolPrice" },
  diesel: { spend: "dieselSpend", price: "dieselPrice" },
  cng: { spend: "cngSpend", price: "cngPrice" },
};

// Form order. Solar and trees come last.
export const STEPS = [
  { id: "electricity", title: "Electricity Bill", icon: "bolt", intro: "How much electricity did your home use in two months?", fields: ["kwh"] },
  { id: "kitchen", title: "Kitchen Usage", icon: "flame", intro: "Cooking fuel used in two months. Fill any combination.", fields: ["lpgCylinders", "png", "wood"] },
  { id: "vehicle", title: "Vehicle Usage", icon: "car", intro: "Fuel used by your household vehicles in two months.", fields: ["petrol", "diesel", "cng"] },
  { id: "solar", title: "Solar Energy", icon: "sun", intro: "Tell us about solar you already have. Skip if none.", fields: ["panels", "wp"] },
  { id: "trees", title: "Tree Count", icon: "tree", intro: "Trees you already have.", fields: ["trees"] },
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

// Total kWp from panel count and rating (kWp), or null if either is missing.
export function derivedKwp(values) {
  if (!has(values, "panels") || !has(values, "wp")) return null;
  return Number((Number(values.panels) * Number(values.wp)).toFixed(6)); // the panel rating is already in kWp; rounded to drop floating-point noise (12 × 0.35 = 4.2)
}

// Money spent divided by the price per litre (or kg), or null if it cannot be worked out.
export function estimatedQuantity(values, fuel) {
  const pair = FUELS[fuel];
  if (!pair || !has(values, pair.spend) || !has(values, pair.price) || !(Number(values[pair.price]) > 0)) return null;
  return Number(values[pair.spend]) / Number(values[pair.price]);
}

// Spend or price given without the other (or a price of 0), and no actual quantity to use instead.
export function incompleteEstimates(values) {
  return Object.entries(FUELS)
    .filter(([fuel, p]) => !has(values, fuel) && ((values[p.spend] ?? "") !== "" || (values[p.price] ?? "") !== "")
      && estimatedQuantity(values, fuel) === null)
    .map(([fuel]) => fuel);
}

// Replaces blanks with their default, normally "0". Anything already typed, even if invalid, is kept.
// Helper fields, and fuels that have an estimate, stay blank.
export function fillBlanks(values) {
  return Object.fromEntries(Object.entries(FIELDS).map(([key, field]) => {
    if (values[key]) return [key, values[key]];
    if (field.default) return [key, field.default];
    return [key, field.helper || estimatedQuantity(values, key) !== null || (key === "kwh" && values.kwhSpend) ? "" : "0"];
  }));
}

// Total capacity is always panels x capacity of one panel.
export function capacityKwp(values) {
  return derivedKwp(values) ?? 0;
}

// The items that change the result.
export function missingItems(values, electricityEstimated = false) {
  const solarKnown = derivedKwp(values) !== null || (has(values, "panels") && Number(values.panels) === 0);
  const items = [
    ["Electricity", has(values, "kwh") || electricityEstimated],
    ["Solar", solarKnown],
    ...["lpgCylinders", "png", "wood", "petrol", "diesel", "cng", "trees"]
      .map((k) => [FIELDS[k].short, has(values, k) || estimatedQuantity(values, k) !== null]),
  ];
  return items.filter(([, known]) => !known).map(([name]) => name);
}
