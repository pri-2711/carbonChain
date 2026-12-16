// Which Gujarat electricity tariff applies to a place. Pure; safe in the browser.
// States and districts come from lib/geography.js. The DISCOM of each district comes from the tariff data.
import { canonicalDistrict, canonicalState, districtsOf, fold } from "./geography.js";
import { SUPPLY, TARIFF_CATEGORIES } from "./tariff.js";

export const AREAS = ["urban", "rural"];
export const TARIFF_STATE = "Gujarat";
export const isTariff = (text) => TARIFF_CATEGORIES.includes(text);
export const DISCOM_DISTRICTS = Object.values(SUPPLY.stateDiscomByDistrict).flat();

/**
 * @param { state, district, city, settlement: { type: "urban" | "rural" } } as saved in the profile
 * @returns { supported: true, discom, tariff } or { supported: false, reason }
 *   reason: "unsupported_state" | "unknown_district" | "no_area" | "torrent"
 * A Torrent Power city is refused rather than given a state DISCOM tariff, because no Torrent tariff is held.
 */
export function tariffFor({ state, district, city, settlement } = {}) {
  if (canonicalState(state) !== TARIFF_STATE) return { supported: false, reason: "unsupported_state" };
  const name = canonicalDistrict(TARIFF_STATE, district);
  const discom = name && Object.entries(SUPPLY.stateDiscomByDistrict).find(([, list]) => list.includes(name))?.[0];
  if (!discom) return { supported: false, reason: "unknown_district" };
  const area = settlement?.type;
  if (!AREAS.includes(area)) return { supported: false, reason: "no_area" };
  if (area === "urban" && SUPPLY.torrentCities.some((c) => fold(c) === fold(city))) return { supported: false, reason: "torrent" };
  return { supported: true, discom, tariff: area === "rural" ? "rgp-rural" : "rgp-urban" };
}

export const gujaratDistricts = () => districtsOf(TARIFF_STATE);
