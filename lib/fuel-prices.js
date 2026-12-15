// The one place fuel prices are looked up. Prices come from data/fuel-prices.json, never from a component.
import data from "../data/fuel-prices.json" with { type: "json" };

export const FUELS_PRICED = ["petrol", "diesel", "cng"];
const DAY = 86_400_000;
const MAX_AGE_DAYS = Number(process.env.FUEL_PRICE_MAX_AGE_DAYS) > 0 ? Number(process.env.FUEL_PRICE_MAX_AGE_DAYS) : 30;
const norm = (text) => String(text ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Prices for a place, or { available: false, reason }.
 * Only an exact city match is used. A town in the same district is not given its neighbour's price.
 * reason: "no_location" | "no_data" | "stale"
 */
export function fuelPricesFor({ city } = {}, now = new Date()) {
  if (!norm(city)) return { available: false, reason: "no_location" };
  const entry = Object.entries(data.cities).find(([name]) => norm(name) === norm(city));
  if (!entry) return { available: false, reason: "no_data" };
  const age = (now - new Date(data.asOf)) / DAY;
  if (!(age <= MAX_AGE_DAYS)) return { available: false, reason: "stale" };
  const { petrol, diesel, cng } = entry[1];
  return { available: true, city: entry[0], asOf: data.asOf, prices: { petrol, diesel, cng } };
}
