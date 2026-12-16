// Decides whether a named place is urban or rural. Server only (it calls OpenStreetMap's Nominatim).
//   1. The place has the district's own name (or a known alternate spelling): urban, basis "district". No lookup.
//   2. Otherwise Nominatim is asked about "city, district, state". Only a result inside the chosen district counts.
//      City, town and parts of a city are urban; village and hamlet are rural. basis "geocoder".
//   3. If Nominatim does not answer or finds no place in that district, the first rule applies: not the district's name
//      means rural, basis "assumed". The caller can tell the user that this was assumed.
import { canonicalDistrict, fold, ruleSettlement } from "../geography.js";

const AGENT = "CarbonChain/1.0 (university project)";
const URBAN = new Set(["city", "town", "suburb", "neighbourhood", "quarter", "city_district", "borough"]);
const RURAL = new Set(["village", "hamlet", "isolated_dwelling"]);
const cache = new Map();

export async function resolveSettlement({ state, district, city }, fetchImpl = fetch) {
  const rule = ruleSettlement({ state, district, city });
  if (rule.basis === "district") return rule;
  const key = [state, district, city].map(fold).join("|");
  if (cache.has(key)) return cache.get(key);
  let result = rule;
  try {
    const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: `${city}, ${district}, ${state}, India`, format: "json", limit: "8", addressdetails: "1", countrycodes: "in" })}`;
    const response = await fetchImpl(url, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(String(response.status));
    const wanted = fold(canonicalDistrict(state, district));
    const hit = (await response.json()).find((r) => {
      const inDistrict = fold(r.address?.state_district ?? r.address?.county) === wanted;
      return inDistrict && (URBAN.has(r.addresstype) || RURAL.has(r.addresstype)) && fold(r.name ?? "").includes(fold(city).slice(0, 4));
    });
    if (hit) result = { type: URBAN.has(hit.addresstype) ? "urban" : "rural", basis: "geocoder" };
    cache.set(key, result);
  } catch { /* no answer: the first rule stands and is not cached */ }
  return result;
}

// Place-name suggestions for the typing box (Photon, which allows search-as-you-type). Only places in the chosen state.
export async function suggestPlaces(state, text, fetchImpl = fetch) {
  const query = String(text ?? "").trim().slice(0, 60);
  if (query.length < 3) return [];
  const url = `https://photon.komoot.io/api/?${new URLSearchParams({ q: `${query} ${state}`, limit: "15", lang: "en" })}&osm_tag=place`;
  const response = await fetchImpl(url, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(String(response.status));
  const { features } = await response.json();
  const names = features.filter((f) => fold(f.properties?.state) === fold(state) && f.properties?.name).map((f) => f.properties.name);
  return [...new Set(names)].slice(0, 8);
}
