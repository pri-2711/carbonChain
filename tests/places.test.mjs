import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_ENDPOINTS, distanceKm, findPlaces, geocode, PlacesError, resetPlacesState } from "../lib/server/places.js";

const [PRIMARY, SECOND, THIRD, FOURTH] = DEFAULT_ENDPOINTS;
beforeEach(resetPlacesState);

const geocoded = (state = "Gujarat") => [{ lat: "22.30", lon: "73.19", display_name: `Testpur, District, ${state}, India` }];
const el = (id, name, tags, lat, lon, type = "node") => ({ type, id, lat, lon, tags: { name, ...tags } });
const NURSERIES = [
  el(1, "Far Nursery", { shop: "garden_centre", phone: "+91 99999 00000" }, 22.35, 73.2),
  el(2, "Near Nursery", { landuse: "plant_nursery", website: "https://example.org" }, 22.31, 73.19),
  { type: "node", id: 3, lat: 22.3, lon: 73.19, tags: { shop: "garden_centre" } }, // no name: dropped
  el(4, "A bakery", { shop: "bakery" }, 22.3, 73.19), // not a plantation tag: dropped
  el(5, "Too Far", { shop: "garden_centre" }, 23.9, 75.0), // outside the circle: dropped
  el(6, "Near Nursery", { landuse: "plant_nursery" }, 22.3101, 73.1901, "way"), // same place mapped twice: one pin
  el(7, "Forest Range Office", { office: "government" }, 22.32, 73.2), // generic office, forest name
  el(8, "City Tax Office", { office: "government" }, 22.32, 73.2), // generic office, other name: dropped
  el(9, "Green Earth Foundation", { office: "foundation" }, 22.33, 73.2), // nature name: kept
  el(10, "Rotary Club", { office: "association" }, 22.33, 73.2), // not about nature: dropped
];

// A scripted network. behaviour[host] is a function (callNumber) -> Response-like, or a string shortcut.
function network(behaviour, { geo = geocoded() } = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const u = String(url);
    const host = new URL(u).host;
    calls.push({ host, url: u, body: init.body ? String(init.body) : "" });
    if (host === "nominatim.openstreetmap.org") {
      if (geo === "down") return { ok: false, status: 503, text: async () => "", headers: new Headers() };
      return { ok: true, status: 200, text: async () => JSON.stringify(geo), headers: new Headers() };
    }
    const n = calls.filter((c) => c.host === host).length;
    const how = behaviour[host];
    if (!how) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
    return typeof how === "function" ? how(n) : how;
  };
  return { fetch, calls, overpassCalls: () => calls.filter((c) => c.host !== "nominatim.openstreetmap.org") };
}
const ok = (elements) => ({ ok: true, status: 200, text: async () => JSON.stringify({ elements }), headers: new Headers() });
const status = (code, headers = {}) => ({ ok: false, status: code, text: async () => "error", headers: new Headers(headers) });
const html = { ok: true, status: 200, text: async () => "<html>runtime error: open64</html>", headers: new Headers() };
const timeout = () => { throw Object.assign(new Error("aborted"), { name: "TimeoutError" }); };
const run = (net, extra = {}) => findPlaces("Testpur", "District", "Gujarat", { fetch: net.fetch, env: extra.env ?? {}, sleep: async () => {} });
const host = (url) => new URL(url).host;

test("geocoding: success returns coordinates; a place outside the state is not found; the service being down is reported", async () => {
  const g = await geocode("Testpur", "District", "Gujarat", { fetch: network({}).fetch });
  assert.deepEqual([g.lat, g.lng], [22.3, 73.19]);
  assert.equal(await geocode("Mumbai", "Surat", "Gujarat", { fetch: network({}, { geo: [{ lat: "19", lon: "72", display_name: "Mumbai, Maharashtra, India" }] }).fetch }), null);
  await assert.rejects(geocode("x", "y", "Gujarat", { fetch: network({}, { geo: "down" }).fetch }), (e) => e instanceof PlacesError && e.code === "geocoder_unavailable" && e.attempts[0].status === 503);
  await assert.rejects(findPlaces("Mumbai", "Surat", "Gujarat", { fetch: network({}, { geo: [] }).fetch, env: {} }), (e) => e.code === "not_found");
});

test("primary Overpass server answers: real results only, sorted by distance, deduplicated, filtered by radius", async () => {
  const net = network({ [host(PRIMARY)]: () => ok(NURSERIES) });
  const r = await run(net);
  assert.equal(r.provider, "openstreetmap");
  assert.equal(r.source.endpoint, host(PRIMARY));
  assert.deepEqual(r.places.map((p) => p.name), ["Near Nursery", "Forest Range Office", "Green Earth Foundation", "Far Nursery"]);
  assert.deepEqual(r.places.map((p) => p.category), ["Plant nursery", "Forest office", "Environmental organisation", "Garden centre or nursery"]);
  assert.ok(r.places.every((p) => p.distanceKm <= r.radiusKm), "nothing outside the search circle");
  assert.equal(net.overpassCalls().length, 1, "one request is enough when there are results");
  const near = r.places[0];
  assert.deepEqual([near.lat, near.lng], [22.31, 73.19], "coordinates are exactly what OpenStreetMap returned");
  assert.equal(near.osmUrl, "https://www.openstreetmap.org/node/2");
  assert.equal(near.website, "https://example.org");
  assert.equal(near.phone, null, "a missing phone stays missing");
  assert.equal(r.places.find((p) => p.name === "Far Nursery").phone, "+91 99999 00000");
  assert.ok(!("rating" in near), "no ratings are made up");
});

test("the Overpass query asks for the nursery, garden centre and forestry tags", async () => {
  const net = network({ [host(PRIMARY)]: () => ok(NURSERIES) });
  await run(net);
  const q = decodeURIComponent(net.overpassCalls()[0].body.replace(/\+/g, " "));
  for (const tag of ["garden_centre|garden|nursery", "plant_nursery|nursery", '"office"="forestry"', '"government"="forestry"']) assert.ok(q.includes(tag), tag);
  assert.ok(!q.includes("amenity"), "amenity=nursery is not searched (it means a children's nursery)");
  assert.match(q, /around:25000,22\.3,73\.19/);
});

test("primary times out: the next server is used", async () => {
  const net = network({ [host(PRIMARY)]: timeout, [host(SECOND)]: () => ok(NURSERIES) });
  const r = await run(net);
  assert.equal(r.source.endpoint, host(SECOND));
  assert.deepEqual(net.overpassCalls().map((c) => c.host), [host(PRIMARY), host(SECOND)]);
});

test("HTTP 502 and 504 fall back; HTTP 429 falls back and rests that server; HTTP 200 with an HTML error page falls back", async () => {
  for (const [name, first] of [["502", status(502)], ["504", status(504)], ["429", status(429, { "retry-after": "30" })], ["html", html]]) {
    resetPlacesState();
    const net = network({ [host(PRIMARY)]: () => first, [host(SECOND)]: () => ok(NURSERIES) });
    const r = await run(net);
    assert.equal(r.source.endpoint, host(SECOND), name);
    // the failed server now rests: the next search does not ask it again
    const second = await findPlaces("Otherpur", "District", "Gujarat", { fetch: net.fetch, env: {}, sleep: async () => {} });
    assert.ok(second.places.length > 0);
    assert.equal(net.overpassCalls().filter((c) => c.host === host(PRIMARY)).length, 1, `${name}: the failing server is left alone for a while`);
  }
});

test("all servers unavailable: a clear error with each attempt, and the failure is not cached", async () => {
  const net = network({ [host(PRIMARY)]: () => status(502), [host(SECOND)]: timeout, [host(THIRD)]: () => html, [host(FOURTH)]: () => status(429) });
  await assert.rejects(run(net), (e) => e instanceof PlacesError && e.code === "places_unavailable" && e.attempts.length === 4
    && e.attempts[0].status === 502 && e.attempts[1].error === "timeout" && e.attempts[2].error === "not_json" && e.attempts[3].error === "rate_limited");
  // later, a server recovers
  const recovered = network({ [host(SECOND)]: () => ok(NURSERIES) });
  resetPlacesState();
  assert.equal((await run(recovered)).places.length, 4);
});

test("requests are sequential, never parallel", async () => {
  let running = 0, peak = 0;
  const slow = async () => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 5)); running--; return status(502); };
  const net = network({ [host(PRIMARY)]: slow, [host(SECOND)]: slow, [host(THIRD)]: slow, [host(FOURTH)]: slow });
  await assert.rejects(run(net));
  assert.equal(peak, 1);
});

test("empty results: widened once to 50 km, then an empty list (not an error)", async () => {
  const net = network({ [host(PRIMARY)]: () => ok([]) });
  const r = await run(net);
  assert.deepEqual(r.places, []);
  assert.equal(r.radiusKm, 50);
  assert.deepEqual(net.overpassCalls().map((c) => /around:(\d+)/.exec(c.body)?.[1] ?? /around%3A(\d+)/.exec(c.body)[1]), ["25000", "50000"]);
});

test("successful searches are cached, and identical searches at the same time share one request", async () => {
  const net = network({ [host(PRIMARY)]: () => ok(NURSERIES) });
  const [a, b] = await Promise.all([run(net), run(net)]);
  assert.equal(net.overpassCalls().length, 1);
  assert.deepEqual(a, b);
  await run(net);
  assert.equal(net.overpassCalls().length, 1, "served from the cache");
});

test("the server list can be replaced with OVERPASS_ENDPOINTS (https only)", async () => {
  const net = network({ "overpass.example.org": () => ok(NURSERIES) });
  const r = await run(net, { env: { OVERPASS_ENDPOINTS: "https://overpass.example.org/api/interpreter, http://insecure.example.org/x" } });
  assert.equal(r.source.endpoint, "overpass.example.org");
  assert.deepEqual(net.overpassCalls().map((c) => c.host), ["overpass.example.org"]);
});

test("pins match the places: every pin is a returned place with its own coordinates", async () => {
  const r = await run(network({ [host(PRIMARY)]: () => ok(NURSERIES) }));
  const byId = new Map(NURSERIES.filter((e) => e.lat).map((e) => [`osm-${e.type}-${e.id}`, e]));
  for (const p of r.places) { const e = byId.get(p.id); assert.ok(e, p.id); assert.equal(p.lat, e.lat); assert.equal(p.lng, e.lon); assert.equal(p.name, e.tags.name); }
  assert.ok(Math.abs(distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) - 111.2) < 0.3);
});

test("no Google Places code, key or setting is left", () => {
  for (const file of ["../lib/server/places.js", "../app/api/places/route.js", "../.env.example", "../components/plantation/PlantationFinder.js", "../components/plantation/PlaceMap.js"]) {
    const text = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.ok(!/google|GOOGLE_PLACES|places\.googleapis/i.test(text), `${file} mentions Google`);
  }
});

test("district-only search asks for the district's boundary area and keeps places far from the place, with no radius limit", async () => {
  resetPlacesState();
  const calls = [];
  const fetchStub = async (url, init) => {
    calls.push({ url: String(url), body: init?.body ? String(init.body) : "" });
    if (String(url).includes("nominatim")) {
      const q = new URL(url).searchParams.get("q");
      return new Response(JSON.stringify(q.includes("district") ? [{ osm_type: "relation", osm_id: 1953588, class: "boundary", lat: "22.5", lon: "72.9", display_name: "Anand, Gujarat, India" }] : [{ lat: "22.56", lon: "72.93", display_name: "Anand, Gujarat, India" }]), { status: 200 });
    }
    return new Response(JSON.stringify({ elements: [{ type: "node", id: 1, lat: 22.9, lon: 73.2, tags: { name: "Far Nursery", shop: "garden_centre" } }] }), { status: 200 });
  };
  const out = await findPlaces("Rampura", "Anand", "Gujarat", { fetch: fetchStub, env: {}, sleep: async () => {}, scope: "district" });
  const overpass = calls.find((c) => c.url.includes("overpass"));
  assert.ok(decodeURIComponent(overpass.body).includes("area(3601953588)->.d;") && decodeURIComponent(overpass.body).includes("(area.d)") && !decodeURIComponent(overpass.body).includes("around:"));
  assert.deepEqual([out.scope, out.radiusKm, out.places.length, out.places[0].name], ["district", null, 1, "Far Nursery"]); // about 50 km away, still listed
});

test("district-only search falls back to the district's centre (25 km, then 50 km) when nothing is mapped inside the boundary", async () => {
  resetPlacesState();
  const queries = [];
  const fetchStub = async (url, init) => {
    if (String(url).includes("nominatim")) {
      const q = new URL(url).searchParams.get("q");
      return new Response(JSON.stringify(q.includes("district") ? [{ osm_type: "relation", osm_id: 1953588, class: "boundary", lat: "22.5", lon: "72.9", display_name: "Anand, Gujarat, India" }] : [{ lat: "22.56", lon: "72.93", display_name: "Anand, Gujarat, India" }]), { status: 200 });
    }
    const q = decodeURIComponent(String(init.body));
    queries.push(q);
    return new Response(JSON.stringify({ elements: q.includes("around:50000,22.5,72.9") ? [{ type: "node", id: 7, lat: 22.6, lon: 72.95, tags: { name: "Near Nursery", shop: "garden_centre" } }] : [] }), { status: 200 });
  };
  const out = await findPlaces("Rampura", "Anand", "Gujarat", { fetch: fetchStub, env: {}, sleep: async () => {}, scope: "district" });
  assert.equal(queries.length, 3); // the boundary, then 25 km, then 50 km around the district centre
  assert.deepEqual([out.scope, out.radiusKm, out.places.map((p) => p.name)], ["district", 50, ["Near Nursery"]]);
});

test("district-only search still works when the village name cannot be found: the district's centre is used", async () => {
  resetPlacesState();
  const fetchStub = async (url) => {
    if (String(url).includes("nominatim")) {
      const q = new URL(url).searchParams.get("q");
      return new Response(JSON.stringify(q.includes("district") ? [{ osm_type: "relation", osm_id: 1953588, class: "boundary", lat: "22.5", lon: "72.9", display_name: "Anand, Gujarat, India" }] : []), { status: 200 });
    }
    return new Response(JSON.stringify({ elements: [{ type: "node", id: 9, lat: 22.51, lon: 72.91, tags: { name: "District Nursery", shop: "garden_centre" } }] }), { status: 200 });
  };
  const out = await findPlaces("Unknown village", "Anand", "Gujarat", { fetch: fetchStub, env: {}, sleep: async () => {}, scope: "district" });
  assert.deepEqual([out.center, out.places.map((p) => p.name)], [{ lat: 22.5, lng: 72.9 }, ["District Nursery"]]);
  resetPlacesState();
  await assert.rejects(findPlaces("Unknown village", "Anand", "Gujarat", { fetch: fetchStub, env: {}, sleep: async () => {} }), /not_found/); // the normal search still needs the place
});
