// Gujarat location handling: which electricity tariff applies. Pure; safe in the browser.
import { SUPPLY, TARIFF_CATEGORIES } from "./tariff.js";

export const DISTRICTS = Object.values(SUPPLY.stateDiscomByDistrict).flat().sort((a, b) => a.localeCompare(b));
export const AREAS = ["urban", "rural"];

const norm = (text) => String(text ?? "").trim().toLowerCase().replace(/\s+/g, " ");
export const isDistrict = (text) => DISTRICTS.some((d) => norm(d) === norm(text));
export const canonicalDistrict = (text) => DISTRICTS.find((d) => norm(d) === norm(text)) ?? null;

/**
 * @param { district, city, area } area is "urban" or "rural" (a Gram Panchayat connection)
 * @returns { supported: true, discom, tariff } or { supported: false, reason }
 *   reason: "unknown_district" | "torrent" | "no_area"
 * A Torrent Power city is refused rather than given a state DISCOM tariff, because no Torrent tariff is held.
 */
export function tariffFor({ district, city, area } = {}) {
  const name = canonicalDistrict(district);
  if (!name) return { supported: false, reason: "unknown_district" };
  if (!AREAS.includes(area)) return { supported: false, reason: "no_area" };
  if (area === "urban" && SUPPLY.torrentCities.some((c) => norm(c) === norm(city))) return { supported: false, reason: "torrent" };
  const discom = Object.entries(SUPPLY.stateDiscomByDistrict).find(([, list]) => list.includes(name))[0];
  return { supported: true, discom, tariff: area === "rural" ? "rgp-rural" : "rgp-urban" };
}

export const isTariff = (text) => TARIFF_CATEGORIES.includes(text);
