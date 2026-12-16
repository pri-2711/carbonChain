// The one place that knows India's states, their districts (Local Government Directory) and how place names are compared.
// Pure; safe in the browser. Having districts here only means location selection works; see lib/location.js for tariffs.
import data from "../data/india-geography.json" with { type: "json" };

export const STATES = data.states.map((s) => s.name);

// Names are compared without case, spaces, hyphens, accents or doubled vowels, so "Gir-Somnath", "gir somnath " and "Ahmadabad" agree.
export const fold = (text) => String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[^a-z0-9]/g, "").replace(/w/g, "v").replace(/([aeiou])\1+/g, "$1");

export const canonicalState = (text) => STATES.find((s) => fold(s) === fold(text)) ?? null;
export const districtsOf = (state) => data.states.find((s) => s.name === canonicalState(state))?.districts ?? [];
export const hasDistricts = (state) => districtsOf(state).length > 0;

const stateData = (state) => data.states.find((s) => s.name === canonicalState(state));
const namesOf = (state, district) => [district, ...(stateData(state)?.aliases?.[district] ?? [])].map(fold);
// The district's official (LGD) name for a typed or chosen one (aliases accepted), or null.
export const canonicalDistrict = (state, text) => districtsOf(state).find((d) => namesOf(state, d).includes(fold(text))) ?? null;
export const noteOf = (state) => stateData(state)?.note ?? null;
export const isLocation = ({ state, district } = {}) => canonicalDistrict(state, district) !== null;

/**
 * The first, offline rule for what kind of place a name is: the district's own name (or a known alternate spelling)
 * is the district's main city, anything else is taken to be a village. basis "assumed" marks that the rule alone decided.
 */
export function ruleSettlement({ state, district, city }) {
  const name = canonicalDistrict(state, district);
  if (name && namesOf(state, name).includes(fold(city))) return { type: "urban", basis: "district" };
  return { type: "rural", basis: "assumed" };
}
