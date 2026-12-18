// Approved Carbon Chain constants: the single structured source for the
// backend's deterministic checks.
//
// Source of truth: docs/reference/TECHNICAL.md section 4.2 (seed data) and
// sections 7 and 8 (methodology). These are the same values as the mobile
// calculator's constants/emissionFactors.js. tests/unit/facts.test.js checks
// both files and fails if anything here drifts. Do not edit these numbers
// unless the approved documentation changes first.

export const EMISSION_FACTORS = Object.freeze({
  kwh: { value: 1.02, unit: 'kg CO2e per kWh', label: 'Grid electricity' },
  png: { value: 1.88, unit: 'kg CO2e per SCM', label: 'PNG' },
  lpg: { value: 2.98, unit: 'kg CO2e per kg', label: 'LPG' },
  wood: { value: 1.75, unit: 'kg CO2e per kg', label: 'Firewood' },
  petrol: { value: 2.3, unit: 'kg CO2e per litre', label: 'Petrol' },
  diesel: { value: 2.7, unit: 'kg CO2e per litre', label: 'Diesel' },
  cng: { value: 2.7, unit: 'kg CO2e per kg', label: 'CNG' },
});

export const CONSTANTS = Object.freeze({
  solar_yield: 120, // kWh per kWp per month
  period_months: 2, // every amount covers two months
  tree: 5, // kg CO2e per established tree per two months
  tree_per_year: 30, // 30 kg a year ÷ 6 = 5 per two months
  solar_per_kwp: 244.8, // 120 × 1.02 × 2, kg CO2e per kWp per two months
});

export const STRATEGIES = Object.freeze(['Solar only', 'Trees only', 'Solar + trees (50:50)']);

// Tree species offered in the mobile app's species planting plan, with their
// sequestration rates in kg CO2e per established tree per two months: the
// owner's species picture of 15 December 2026 (names as in the picture,
// Copperpod removed at the owner's request) and Peepal from a Gujarat study.
// Source of truth: constants/treeSpecies.json and docs/reference/TECHNICAL.md
// section 16; tests/unit/facts.test.js fails if these drift from the app's
// data. `names` are the lower-case names a reply may use for the species,
// including local names in Latin letters; `clientFigure` marks the client's
// figures that no study was found to support (the app says so too).
export const TREE_SPECIES = Object.freeze(
  [
    { id: 'neem', commonName: 'Neem', scientificName: 'Azadirachta indica', rate: 11.49, names: ['neem', 'azadirachta indica', 'limdo', 'limda'] },
    { id: 'banyan', commonName: 'Banyan', scientificName: 'Ficus benghalensis', rate: 11.67, names: ['banyan', 'ficus benghalensis', 'vad', 'bargad'] },
    { id: 'peepal', commonName: 'Peepal', scientificName: 'Ficus religiosa', rate: 8.36, names: ['peepal', 'pipal', 'peepul', 'piplo', 'ficus religiosa', 'sacred fig'] },
    {
      id: 'false-ashoka',
      commonName: 'False Ashoka (Mast Tree)',
      scientificName: 'Monoon longifolium',
      rate: 4.04,
      clientFigure: true,
      names: ['false ashoka', 'mast tree', 'monoon longifolium', 'polyalthia longifolia', 'ashopalav', 'asopalav'],
    },
    { id: 'mango', commonName: 'Mango', scientificName: 'Mangifera indica', rate: 9.51, names: ['mango', 'mangifera indica'] },
    {
      id: 'indian-almond',
      commonName: 'Indian Almond (Badam)',
      scientificName: 'Terminalia catappa',
      rate: 4.75,
      clientFigure: true,
      names: ['indian almond', 'tropical almond', 'terminalia catappa', 'desi badam', 'deshi badam'],
    },
    { id: 'date-palm', commonName: 'Date Palm', scientificName: 'Phoenix dactylifera', rate: 11.19, clientFigure: true, names: ['date palm', 'phoenix dactylifera', 'khajur', 'khajuri'] },
  ].map(Object.freeze),
);

// Species the app no longer offers, removed at the owner's request on 15
// December 2026. A reply must give no rate for them.
export const EXCLUDED_TREE_SPECIES = Object.freeze(
  [
    {
      id: 'copperpod',
      commonName: 'Copperpod (Yellow Flame Tree)',
      scientificName: 'Peltophorum pterocarpum',
      names: ['copperpod', 'copper pod', 'yellow flame tree', 'yellow flame', 'peltophorum pterocarpum'],
    },
    { id: 'rain-tree', commonName: 'Rain Tree', scientificName: 'Samanea saman', names: ['rain tree', 'raintree', 'samanea saman', 'albizia saman'] },
    { id: 'vilayati-babul', commonName: 'Vilayati Babul', scientificName: 'Prosopis juliflora', names: ['vilayati babul', 'prosopis juliflora'] },
  ].map(Object.freeze),
);

// Plants the app lists as good to grow but never counts as an offset
// (constants/treeSpecies.json "otherPlants"). A reply must give no CO2 rate
// for them. They are not topic cues for the scope check: only the output
// check uses them.
export const NOT_COUNTED_PLANTS = Object.freeze(
  [
    { id: 'tulsi', commonName: 'Tulsi (holy basil)', scientificName: 'Ocimum tenuiflorum', names: ['tulsi', 'tulasi', 'holy basil', 'ocimum tenuiflorum', 'ocimum sanctum'] },
    { id: 'wheat', commonName: 'Wheat', scientificName: 'Triticum aestivum', names: ['wheat', 'triticum aestivum'] },
  ].map(Object.freeze),
);

export const TREE_SPECIES_RATES = Object.freeze(TREE_SPECIES.map((s) => s.rate));
/** The same rates per year (× 6, two decimals), the only yearly species values a reply may give. */
export const TREE_SPECIES_YEARLY = Object.freeze(TREE_SPECIES.map((s) => Number((s.rate * 6).toFixed(2))));

/** Values a reply may give for "X kg CO2e per <unit>", by unit. */
export const ALLOWED_PER_UNIT = Object.freeze({
  kwh: [1.02],
  scm: [1.88],
  kg: [2.98, 1.75, 2.7],
  litre: [2.3, 2.7],
  tree: [5, 30, ...TREE_SPECIES_RATES],
  kwp: [244.8],
  unit: [1.02, 1.88, 2.98, 1.75, 2.3, 2.7],
});

/**
 * General science (approved knowledge 14-carbon-science.md): values a reply
 * may give for "X kg CO2(e) per kg of <substance>". They are accepted only
 * when that substance is named, so they can never pass as a fuel factor:
 * carbon → CO2 is 44/12 (about 3.67); burning pure methane gives about
 * 2.74 kg CO2 per kg; the IPCC AR6 GWP-100 of methane is 27.0 (29.8 fossil)
 * and of nitrous oxide 273.
 */
export const SCIENCE_PER_KG = Object.freeze({
  carbon: [3.67, 3.664, 3.66],
  methane: [2.74, 2.744, 27, 29.8],
  'nitrous oxide': [273],
});

/** Values a reply may give for "kWh per kWp": 120 a month, 240 per two-month period. */
export const ALLOWED_KWH_PER_KWP = Object.freeze([120, 240]);

/** Numbers that may follow the word "factor". */
export const ALLOWED_FACTOR_NUMBERS = Object.freeze([
  ...new Set([...Object.values(EMISSION_FACTORS).map((f) => f.value), 120, 244.8, 2, 5]),
]);
