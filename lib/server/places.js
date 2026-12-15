// Finds plantation-related places near a Gujarat city. Server only.
// Data comes from Google Places (New) when GOOGLE_PLACES_API_KEY is set, otherwise from OpenStreetMap.
// Nothing is invented: a place appears only if the provider returned it, and only with the fields it returned.
const AGENT = "CarbonChain/1.0 (university project)";
const RADIUS_M = 25_000;
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map();

const rad = (d) => (d * Math.PI) / 180;
export function distanceKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const directions = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
const clean = (text) => (typeof text === "string" && text.trim() ? text.trim().slice(0, 200) : null);

async function getJson(url, init, ms = 15_000) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(ms), headers: { "user-agent": AGENT, ...init?.headers } });
  if (!response.ok) throw new Error(`${response.status}`);
  return JSON.parse(await response.text()); // a mirror that answers with an HTML page throws here
}

// City and district to coordinates. Must land in Gujarat, otherwise null.
export async function geocode(city, district) {
  for (const q of [`${city}, ${district}, Gujarat, India`, `${city}, Gujarat, India`]) {
    const hits = await getJson(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "json", limit: "1", countrycodes: "in" })}`);
    if (hits[0] && /gujarat/i.test(hits[0].display_name)) return { lat: Number(hits[0].lat), lng: Number(hits[0].lon) };
  }
  return null;
}

const OSM_CATEGORY = [
  [(t) => t.office === "forestry", "Forest office"],
  [(t) => t.landuse === "plant_nursery", "Plant nursery"],
  [(t) => t.shop === "garden_centre", "Garden centre or nursery"],
  [(t) => t.office === "ngo", "Environmental organisation"],
];

async function fromOpenStreetMap(center) {
  const around = `(around:${RADIUS_M},${center.lat},${center.lng})`;
  const query = `[out:json][timeout:25];(
    nwr${around}["shop"="garden_centre"];
    nwr${around}["landuse"="plant_nursery"];
    nwr${around}["office"="forestry"];
    nwr${around}["office"="ngo"]["name"~"tree|plant|forest|green|environment|van|vruksh|vriksh",i];
  );out center tags 60;`;
  let data;
  for (const endpoint of OVERPASS) {
    try {
      data = await getJson(endpoint, { method: "POST", body: new URLSearchParams({ data: query }) }, 30_000);
      break;
    } catch { /* try the next server */ }
  }
  if (!data) throw new Error("openstreetmap_unavailable");
  return data.elements.flatMap((e) => {
    const t = e.tags ?? {};
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    const name = clean(t.name ?? t["name:en"]);
    const category = OSM_CATEGORY.find(([test]) => test(t))?.[1];
    if (!name || !category || lat === undefined) return [];
    const address = [t["addr:housename"], t["addr:street"], t["addr:suburb"] ?? t["addr:city"]].filter(Boolean).join(", ");
    const website = clean(t.website ?? t["contact:website"]);
    return [{ id: `osm-${e.type}-${e.id}`, name, category, address: clean(address), phone: clean(t.phone ?? t["contact:phone"]),
      website: website && /^https?:\/\//i.test(website) ? website : null, lat, lng, source: "OpenStreetMap" }];
  });
}

const GOOGLE_QUERIES = ["plant nursery", "tree nursery", "plantation NGO tree planting", "social forestry office"];

async function fromGoogle(center, key) {
  const lists = await Promise.all(GOOGLE_QUERIES.map((textQuery) => getJson("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key,
      "x-goog-fieldmask": "places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.rating,places.userRatingCount,places.primaryTypeDisplayName" },
    body: JSON.stringify({ textQuery, maxResultCount: 10, locationBias: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: RADIUS_M } } }),
  })));
  return lists.flatMap((list) => list.places ?? []).flatMap((p) => {
    const name = clean(p.displayName?.text);
    if (!name || !p.location) return [];
    return [{ id: `google-${p.id}`, name, category: clean(p.primaryTypeDisplayName?.text) ?? "Nursery or plantation", address: clean(p.formattedAddress),
      phone: clean(p.nationalPhoneNumber), website: clean(p.websiteUri), lat: p.location.latitude, lng: p.location.longitude,
      rating: typeof p.rating === "number" ? p.rating : null, ratings: p.userRatingCount ?? null, mapsUrl: clean(p.googleMapsUri), source: "Google Maps" }];
  });
}

/**
 * @returns { center, provider, places } sorted by distance, or throws Error with message:
 *   "not_found" (city not located in Gujarat) | "provider_unavailable"
 */
export async function findPlaces(city, district, env = process.env) {
  const cacheKey = `${city}|${district}`.toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  const center = await geocode(city, district).catch(() => { throw new Error("provider_unavailable"); });
  if (!center) throw new Error("not_found");
  const key = env.GOOGLE_PLACES_API_KEY;
  let provider = key ? "google" : "openstreetmap";
  let found;
  try {
    found = key ? await fromGoogle(center, key) : await fromOpenStreetMap(center);
  } catch {
    if (!key) throw new Error("provider_unavailable");
    provider = "openstreetmap"; // the Google request failed, so use the open data instead of showing nothing
    found = await fromOpenStreetMap(center).catch(() => { throw new Error("provider_unavailable"); });
  }
  const seen = new Set();
  const places = found
    .map((p) => ({ ...p, distanceKm: Math.round(distanceKm(center, p) * 10) / 10, directions: directions(p) }))
    .filter((p) => p.distanceKm <= RADIUS_M / 1000 + 5 && !seen.has(p.id) && seen.add(p.id))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 30);
  const value = { center, provider, radiusKm: RADIUS_M / 1000, places };
  cache.set(cacheKey, { at: Date.now(), value });
  return value;
}
