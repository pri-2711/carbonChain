import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculate } from "../lib/server/calculate.js";
import { estimatedQuantity } from "../lib/entries.js";
import { fuelPricesFor } from "../lib/fuel-prices.js";
import { DISTRICTS, tariffFor } from "../lib/location.js";
import { estimateKwh, monthlyEnergyCharge } from "../lib/tariff.js";
import { distanceKm, findPlaces } from "../lib/server/places.js";
import { FACTORS } from "./factors.mjs";

const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test("slab charges for one month, urban and rural", () => {
  near(monthlyEnergyCharge(50, "rgp-urban"), 152.5, 1e-9);
  near(monthlyEnergyCharge(100, "rgp-urban"), 327.5, 1e-9); // 50×3.05 + 50×3.50
  near(monthlyEnergyCharge(250, "rgp-urban"), 950, 1e-9); // + 150×4.15
  near(monthlyEnergyCharge(300, "rgp-urban"), 1210, 1e-9); // + 50×5.20
  near(monthlyEnergyCharge(250, "rgp-rural"), 50 * 2.65 + 50 * 3.1 + 150 * 3.75, 1e-9);
  assert.equal(monthlyEnergyCharge(10, "nope"), null);
});

test("kWh from money spent uses the slabs, not one flat rate, and covers the two-month period", () => {
  const urban = estimateKwh(1900, "rgp-urban"); // ₹950 a month is exactly 250 units
  near(urban.kwh, 500);
  assert.equal(urban.approximate, true);
  assert.ok(urban.notAccounted.includes("fixed charge"), "missing components are named, not hidden");
  const rural = estimateKwh(2 * (50 * 2.65 + 50 * 3.1 + 150 * 3.75 + 50 * 4.9), "rgp-rural");
  near(rural.kwh, 600);
  assert.ok(estimateKwh(1000, "rgp-rural").kwh > estimateKwh(1000, "rgp-urban").kwh, "rural tariff is cheaper, so the same money buys more units");
  assert.notEqual(Math.round(estimateKwh(1900, "rgp-urban").kwh), Math.round(1900 / 3.05), "not a flat first-slab rate");
});

test("an unusable amount or category is not estimated", () => {
  for (const amount of [0, -5, "", "abc", NaN]) assert.equal(estimateKwh(amount, "rgp-urban"), null);
  assert.equal(estimateKwh(1000, "unknown"), null);
});

test("tariff category follows district, area and Torrent Power cities; unknown places are refused", () => {
  assert.deepEqual(tariffFor({ district: "Vadodara", city: "Karjan", area: "urban" }), { supported: true, discom: "MGVCL", tariff: "rgp-urban" });
  assert.deepEqual(tariffFor({ district: "surat", city: "Kamrej", area: "rural" }), { supported: true, discom: "DGVCL", tariff: "rgp-rural" });
  assert.equal(tariffFor({ district: "Surat", city: "Surat", area: "urban" }).reason, "torrent");
  assert.equal(tariffFor({ district: "Atlantis", city: "x", area: "urban" }).reason, "unknown_district");
  assert.equal(tariffFor({ district: "Rajkot", city: "x" }).reason, "no_area");
  assert.equal(new Set(DISTRICTS).size, DISTRICTS.length, "no district is listed under two DISCOMs");
});

test("typed or bill units beat the estimate; the estimate fills in only when none were given", () => {
  const estimated = calculate({ kwhSpend: "1900" }, FACTORS, { tariff: "rgp-urban" });
  const kwhRow = (r) => r.sources.find((s) => s.key === "kwh");
  near(kwhRow(estimated).quantity, 500);
  assert.equal(kwhRow(estimated).estimated, true);
  const typed = calculate({ kwh: "300", kwhSpend: "1900" }, FACTORS, { tariff: "rgp-urban" });
  assert.equal(kwhRow(typed).quantity, 300);
  assert.notEqual(kwhRow(typed).estimated, true);
  // Without a known tariff nothing is guessed, and the result says so.
  const none = calculate({ kwhSpend: "1900" }, FACTORS);
  assert.equal(kwhRow(none).quantity, 0);
  assert.ok(none.incompleteEstimates.includes("kwh"));
});

test("fuel prices come from one dated file; an unknown or stale place gets no price", () => {
  const data = JSON.parse(readFileSync(new URL("../data/fuel-prices.json", import.meta.url), "utf8"));
  assert.match(data.asOf, /^\d{4}-\d{2}-\d{2}$/);
  for (const [city, row] of Object.entries(data.cities)) for (const fuel of ["petrol", "diesel", "cng"]) assert.ok(row[fuel] > 0, `${city} ${fuel}`);
  const surat = fuelPricesFor({ city: "Surat" }, new Date(data.asOf));
  assert.deepEqual(surat.prices, { petrol: 101.82, diesel: 97.95, cng: 93.76 });
  assert.equal(fuelPricesFor({ city: "Karjan" }, new Date(data.asOf)).reason, "no_data");
  assert.equal(fuelPricesFor({}, new Date(data.asOf)).reason, "no_location");
  assert.equal(fuelPricesFor({ city: "Surat" }, new Date("2028-01-01")).reason, "stale");
  assert.equal(fuelPricesFor({ city: "Karjan", district: "Vadodara" }, new Date(data.asOf)).reason, "no_data", "a town does not borrow its district city's price");
  assert.equal(fuelPricesFor({ city: " surat " }, new Date(data.asOf)).city, "Surat");
});

test("fuel quantity is money ÷ price, and a typed quantity wins", () => {
  near(estimatedQuantity({ petrol: "", petrolSpend: "1018.2", petrolPrice: "101.82" }, "petrol"), 10, 1e-9);
  const petrol = (r) => r.sources.find((x) => x.key === "petrol");
  assert.equal(petrol(calculate({ petrol: "5", petrolSpend: "1000", petrolPrice: "100" }, FACTORS)).quantity, 5);
  const filled = petrol(calculate({ petrolSpend: "1000", petrolPrice: "100" }, FACTORS));
  assert.equal(filled.quantity, 10);
  assert.equal(filled.estimated, true);
});

test("places: only provider results become pins, sorted by distance, with nothing invented", async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(String(url));
    const json = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
    if (String(url).includes("nominatim")) return json([{ lat: "22.30", lon: "73.19", display_name: "Vadodara, Gujarat, India" }]);
    return json({ elements: [
      { type: "node", id: 1, lat: 22.35, lon: 73.2, tags: { name: "Far Nursery", shop: "garden_centre", phone: "+91 99999 00000" } },
      { type: "node", id: 2, lat: 22.31, lon: 73.19, tags: { name: "Near Nursery", landuse: "plant_nursery", website: "https://example.org" } },
      { type: "node", id: 3, lat: 22.3, lon: 73.19, tags: { shop: "garden_centre" } }, // no name: dropped
      { type: "node", id: 4, lat: 22.3, lon: 73.19, tags: { name: "A shop", shop: "bakery" } }, // not a plantation category: dropped
      { type: "node", id: 5, lat: 23.9, lon: 75.0, tags: { name: "Too far", shop: "garden_centre" } },
    ] });
  };
  try {
    const found = await findPlaces("Teststad", "Vadodara", {});
    assert.equal(found.provider, "openstreetmap");
    assert.deepEqual(found.places.map((p) => p.name), ["Near Nursery", "Far Nursery"]);
    assert.equal(found.places[1].phone, "+91 99999 00000");
    assert.equal(found.places[0].phone, null, "a missing phone stays missing");
    assert.equal(found.places[0].rating, undefined, "no rating is made up");
    assert.match(found.places[0].directions, /destination=22\.31,73\.19/);
  } finally {
    globalThis.fetch = realFetch;
  }
  near(distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }), 111.2, 0.3);
});

test("places: a place outside Gujarat is not found, and the Google key is used only on the server side", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, text: async () => JSON.stringify([{ lat: "19", lon: "72", display_name: "Mumbai, Maharashtra, India" }]) });
  try {
    await assert.rejects(findPlaces("Mumbai", "Surat", {}), /not_found/);
  } finally {
    globalThis.fetch = realFetch;
  }
  const source = readFileSync(new URL("../lib/server/places.js", import.meta.url), "utf8");
  assert.ok(source.includes("GOOGLE_PLACES_API_KEY"));
  assert.ok(!/NEXT_PUBLIC_[A-Z_]*(GOOGLE|PLACES)/.test(readFileSync(new URL("../.env.example", import.meta.url), "utf8")), "no browser-exposed Google key");
});
