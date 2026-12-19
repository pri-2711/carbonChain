// Finds plantation-related places near a place in India. Server only. OpenStreetMap data only; no API key.
//
//   1. Nominatim turns "place, district, state" into coordinates. The result must lie in the chosen state.
//   2. Overpass (a read-only OpenStreetMap query service) lists mapped nurseries, garden centres, forestry offices and
//      related organisations around those coordinates. Several public Overpass servers are tried in turn.
//
// Public OSM services have usage limits and no uptime guarantee, so requests are sequential (never parallel), failed
// servers rest for a while, successful searches are cached and identical searches in flight share one request.
// Only what OpenStreetMap returns is shown. Nothing is added, and nothing is invented to fill a gap.
import { fold } from "../geography.js";

const AGENT = "CarbonChain/1.0 (university project)";
const DAY_MS = 86_400_000;

// OVERPASS_ENDPOINTS (comma separated) replaces this list. Order is the order tried.
//  - overpass-api.de is the main public server; it often answers 502 "at capacity".
//  - overpass.openstreetmap.fr has worldwide data and was answering when this was written.
//  - The last two have returned HTTP 200 with an HTML error (broken database); they are tried last and fail fast.
//  Not used: overpass.osm.ch (Switzerland only) and api.overpass.ch (a paid service, a different API).
export const DEFAULT_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
export const RADII_KM = [25, 50]; // the wider search runs only if the first finds nothing
const OVERPASS_TIMEOUT_S = 15; // asked of the server; the request itself is abandoned 3 s later
const COOLDOWN_MS = 60_000;
const ROUNDS = 2;
const CACHE_MS = 6 * 60 * 60 * 1000;

const cache = new Map(); // search key -> { at, value }
const inflight = new Map(); // search key -> promise
const cooling = new Map(); // endpoint -> time it may be used again

export function resetPlacesState() { cache.clear(); inflight.clear(); cooling.clear(); }

export class PlacesError extends Error {
  constructor(code, attempts = []) { super(code); this.code = code; this.attempts = attempts; }
}

const rad = (d) => (d * Math.PI) / 180;
export function distanceKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const clean = (text) => (typeof text === "string" && text.trim() ? text.trim().slice(0, 200) : null);
const hostOf = (url) => new URL(url).host;
const endpointsOf = (env) => (env.OVERPASS_ENDPOINTS ? env.OVERPASS_ENDPOINTS.split(",").map((s) => s.trim()).filter((s) => /^https:\/\//.test(s)) : DEFAULT_ENDPOINTS);

// ---- Geocoding (Nominatim) -------------------------------------------------------------------------------------

/** @returns { lat, lng, label } or null when the place is not in that state. Throws PlacesError("geocoder_unavailable"). */
export async function geocode(city, district, state, { fetch: fetchImpl = fetch } = {}) {
  for (const q of [`${city}, ${district}, ${state}, India`, `${city}, ${state}, India`]) {
    let response;
    try {
      response = await fetchImpl(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "json", limit: "1", countrycodes: "in" })}`,
        { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(15_000) });
    } catch (error) {
      throw new PlacesError("geocoder_unavailable", [{ host: "nominatim.openstreetmap.org", error: error.cause?.code ?? error.name }]);
    }
    if (!response.ok) throw new PlacesError("geocoder_unavailable", [{ host: "nominatim.openstreetmap.org", status: response.status }]);
    const hit = JSON.parse(await response.text())[0];
    if (hit && fold(hit.display_name).includes(fold(state))) return { lat: Number(hit.lat), lng: Number(hit.lon), label: hit.display_name };
  }
  return null;
}

/**
 * The OpenStreetMap boundary relation of a district (Nominatim): { area (an Overpass area id), lat, lng (its centre) }, or null when it is not found in that state.
 * Throws PlacesError("geocoder_unavailable").
 */
export async function districtArea(district, state, { fetch: fetchImpl = fetch } = {}) {
  let response;
  try {
    response = await fetchImpl(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: `${district} district, ${state}, India`, format: "json", limit: "5", countrycodes: "in" })}`,
      { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(15_000) });
  } catch (error) {
    throw new PlacesError("geocoder_unavailable", [{ host: "nominatim.openstreetmap.org", error: error.cause?.code ?? error.name }]);
  }
  if (!response.ok) throw new PlacesError("geocoder_unavailable", [{ host: "nominatim.openstreetmap.org", status: response.status }]);
  const hit = JSON.parse(await response.text()).find((h) => h.osm_type === "relation" && h.class === "boundary" && fold(h.display_name).includes(fold(state)));
  return hit ? { area: 3_600_000_000 + Number(hit.osm_id), lat: Number(hit.lat), lng: Number(hit.lon) } : null;
}

// ---- Overpass -------------------------------------------------------------------------------------------------

// Tags searched (checked against what is mapped around Gurugram, Surat and Vadodara in December 2026):
//   shop=garden_centre, shop=garden, shop=nursery   plant shops and garden centres
//   landuse=plant_nursery, landuse=nursery          nursery grounds (landuse=nursery is not documented but is used)
//   office=forestry, government=forestry            forest departments
//   office=government with a forest name            forest offices mapped only generically
//   office=ngo/foundation/association/research, kept only when the name is about trees, plants, forests or nature
// Not searched: amenity=nursery (it means a children's nursery in many places).
const buildQuery = (center, radiusM, areaId = null) => {
  const a = areaId ? "(area.d)" : `(around:${radiusM},${center.lat},${center.lng})`;
  return `[out:json][timeout:${OVERPASS_TIMEOUT_S}];${areaId ? `area(${areaId})->.d;` : ""}(
    nwr${a}["shop"~"^(garden_centre|garden|nursery)$"];
    nwr${a}["landuse"~"^(plant_nursery|nursery)$"];
    nwr${a}["office"="forestry"];
    nwr${a}["government"="forestry"];
    nwr${a}["office"="government"]["name"~"forest|van vibhag",i];
    nwr${a}["office"~"^(ngo|foundation|association|research)$"];
  );out center tags 250;`;
};

const NATURE_NAME = /\b(trees?|plants?|plantation|forests?|forestry|agroforestry|green|greens|nature|environment|environmental|ecology|eco|sapling|vruksh|vriksh|van)\b/i;
const FOREST_NAME = /forest|van vibhag/i;

function categoryOf(tags) {
  const name = tags.name ?? tags["name:en"] ?? "";
  if (tags.office === "forestry" || tags.government === "forestry" || (tags.office === "government" && FOREST_NAME.test(name))) return "Forest office";
  if (tags.landuse === "plant_nursery" || tags.landuse === "nursery") return "Plant nursery";
  if (tags.shop === "garden_centre" || tags.shop === "garden" || tags.shop === "nursery") return "Garden centre or nursery";
  if (["ngo", "foundation", "association", "research"].includes(tags.office) && NATURE_NAME.test(name)) return "Environmental organisation";
  return null;
}

function toPlaces(elements, center, radiusKm) {
  const seen = new Set();
  return elements.flatMap((e) => {
    const t = e.tags ?? {};
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    const name = clean(t.name ?? t["name:en"]);
    const category = categoryOf(t);
    if (!name || !category || typeof lat !== "number" || typeof lng !== "number") return [];
    const km = Math.round(distanceKm(center, { lat, lng }) * 10) / 10;
    if (km > radiusKm) return []; // correct location: nothing outside the search circle
    const dedupe = `${fold(name)}|${lat.toFixed(3)}|${lng.toFixed(3)}`; // a building and its node, or a repeated entry
    if (seen.has(dedupe)) return [];
    seen.add(dedupe);
    const website = clean(t.website ?? t["contact:website"]);
    const address = [t["addr:housename"], t["addr:street"], t["addr:suburb"] ?? t["addr:city"]].filter(Boolean).join(", ");
    return [{
      id: `osm-${e.type}-${e.id}`, name, category, address: clean(address), phone: clean(t.phone ?? t["contact:phone"]),
      website: website && /^https?:\/\//i.test(website) ? website : null, lat, lng, distanceKm: km,
      osmUrl: `https://www.openstreetmap.org/${e.type}/${e.id}`,
      directions: `https://www.openstreetmap.org/directions?to=${lat}%2C${lng}`, // OpenStreetMap's own route page
    }];
  }).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 40);
}

// One Overpass question, asked of each server in turn until one answers with JSON.
async function askOverpass(query, { fetch: fetchImpl, env, sleep, attempts }) {
  const endpoints = endpointsOf(env);
  for (let round = 0; round < ROUNDS; round++) {
    if (round > 0) await sleep(2000);
    const now = Date.now();
    let usable = endpoints.filter((e) => (cooling.get(e) ?? 0) <= now);
    if (!usable.length && round === 0) usable = [[...endpoints].sort((a, b) => (cooling.get(a) ?? 0) - (cooling.get(b) ?? 0))[0]]; // all resting: one cautious try
    for (const endpoint of usable) {
      const started = Date.now();
      const record = { host: hostOf(endpoint) };
      attempts.push(record);
      try {
        const response = await fetchImpl(endpoint, { method: "POST", body: new URLSearchParams({ data: query }),
          headers: { "user-agent": AGENT }, signal: AbortSignal.timeout((OVERPASS_TIMEOUT_S + 3) * 1000) });
        record.status = response.status;
        record.ms = Date.now() - started;
        const text = await response.text();
        if (response.status === 429) {
          const wait = Number(response.headers?.get?.("retry-after")) * 1000;
          cooling.set(endpoint, Date.now() + (wait > 0 ? Math.min(wait, 5 * 60_000) : COOLDOWN_MS));
          record.error = "rate_limited";
          continue;
        }
        if (!response.ok) { cooling.set(endpoint, Date.now() + COOLDOWN_MS); record.error = "server_error"; continue; }
        let json;
        try { json = JSON.parse(text); } catch { cooling.set(endpoint, Date.now() + COOLDOWN_MS); record.error = "not_json"; continue; } // HTTP 200 with an HTML error page
        if (!Array.isArray(json.elements) || /runtime error|timed out|out of memory/i.test(json.remark ?? "")) { record.error = "incomplete"; continue; } // a truncated answer is not trusted
        cooling.delete(endpoint);
        return { elements: json.elements, host: record.host, ms: record.ms };
      } catch (error) {
        record.ms = Date.now() - started;
        record.error = error.name === "TimeoutError" ? "timeout" : error.cause?.code ?? error.name;
        cooling.set(endpoint, Date.now() + COOLDOWN_MS);
      }
    }
  }
  throw new PlacesError("places_unavailable", attempts);
}

/**
 * @returns { center, provider: "openstreetmap", radiusKm, places, source: { endpoint, ms } }
 * @throws PlacesError with code "not_found" | "geocoder_unavailable" | "places_unavailable" (and the attempts made)
 * options: { fetch, env, sleep } for tests.
 */
export function findPlaces(city, district, state, options = {}) {
  const districtOnly = options.scope === "district"; // only places inside the district's boundary
  const key = [city, district, state, districtOnly ? "district" : ""].map(fold).join("|");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return Promise.resolve(hit.value);
  if (inflight.has(key)) return inflight.get(key);
  const run = search(city, district, state, districtOnly, { fetch: options.fetch ?? fetch, env: options.env ?? process.env, sleep: options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))) })
    .then((value) => { cache.set(key, { at: Date.now(), value }); return value; })
    .finally(() => inflight.delete(key));
  inflight.set(key, run);
  return run;
}

async function search(city, district, state, districtOnly, ctx) {
  let center = await geocode(city, district, state, ctx);
  const attempts = [];
  if (districtOnly) {
    const found = await districtArea(district, state, ctx);
    if (!found) throw new PlacesError("not_found");
    // A village that OpenStreetMap cannot place by name must not stop a district search: the district's own centre is used.
    if (!center && Number.isFinite(found.lat) && Number.isFinite(found.lng)) center = { lat: found.lat, lng: found.lng, label: `${district}, ${state}` };
    if (!center) throw new PlacesError("not_found");
    // Everything inside the district's boundary, however far from the place; distances are still measured from the place.
    let answer = await askOverpass(buildQuery(center, 0, found.area), { ...ctx, attempts });
    let places = toPlaces(answer.elements, center, Infinity);
    let radiusKm = null;
    // Nothing mapped inside the district: look near the district's own centre, even if that reaches a little outside it.
    const middle = Number.isFinite(found.lat) && Number.isFinite(found.lng) ? { lat: found.lat, lng: found.lng } : null;
    for (const km of places.length || !middle ? [] : RADII_KM) {
      answer = await askOverpass(buildQuery(middle, km * 1000), { ...ctx, attempts });
      radiusKm = km;
      places = toPlaces(answer.elements, center, Infinity);
      if (places.length) break;
    }
    return { center: { lat: center.lat, lng: center.lng }, provider: "openstreetmap", scope: "district", district, radiusKm,
      places, source: { endpoint: answer.host, ms: answer.ms } };
  }
  if (!center) throw new PlacesError("not_found");
  let last;
  for (const radiusKm of RADII_KM) {
    const answer = await askOverpass(buildQuery(center, radiusKm * 1000), { ...ctx, attempts });
    last = { radiusKm, answer, places: toPlaces(answer.elements, center, radiusKm) };
    if (last.places.length) break;
  }
  return { center: { lat: center.lat, lng: center.lng }, provider: "openstreetmap", radiusKm: last.radiusKm, places: last.places,
    source: { endpoint: last.answer.host, ms: last.answer.ms } };
}
