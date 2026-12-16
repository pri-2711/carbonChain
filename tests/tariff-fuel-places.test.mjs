import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculate } from "../lib/server/calculate.js";
import { estimatedQuantity } from "../lib/entries.js";
import { fuelPricesFor } from "../lib/fuel-prices.js";
import { DISCOM_DISTRICTS, tariffFor } from "../lib/location.js";
import { canonicalDistrict, canonicalState, districtsOf, fold, hasDistricts, isLocation, ruleSettlement, STATES } from "../lib/geography.js";
import { resolveSettlement, suggestPlaces } from "../lib/server/settlement.js";
import { estimateKwh, monthlyEnergyCharge } from "../lib/tariff.js";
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

const G = "Gujarat";
const urban = { type: "urban", basis: "district" }, rural = { type: "rural", basis: "geocoder" };

test("tariff category follows the resolved settlement, the district's DISCOM and Torrent Power cities; unknown places are refused", () => {
  assert.deepEqual(tariffFor({ state: G, district: "Vadodara", city: "Karjan", settlement: urban }), { supported: true, discom: "MGVCL", tariff: "rgp-urban" });
  assert.deepEqual(tariffFor({ state: "gujarat", district: "surat", city: "Kamrej", settlement: rural }), { supported: true, discom: "DGVCL", tariff: "rgp-rural" });
  assert.equal(tariffFor({ state: G, district: "Surat", city: " SURAT ", settlement: urban }).reason, "torrent");
  assert.equal(tariffFor({ state: G, district: "Atlantis", city: "x", settlement: urban }).reason, "unknown_district");
  assert.equal(tariffFor({ state: G, district: "Rajkot", city: "x" }).reason, "no_area", "no settlement, no tariff");
  assert.equal(tariffFor({ state: "Kerala", district: "Idukki", city: "x", settlement: urban }).reason, "unsupported_state");
  assert.equal(tariffFor({ state: "Haryana", district: "Gurugram", city: "Gurugram", settlement: urban }).reason, "unsupported_state", "location support is not tariff support");
});

test("one geography: Gujarat's districts are the DISCOM districts; other states have districts but no tariff", () => {
  assert.equal(STATES.length, 36);
  assert.deepEqual([...districtsOf(G)].sort(), [...DISCOM_DISTRICTS].sort(), "every district has exactly one DISCOM");
  assert.equal(new Set(DISCOM_DISTRICTS).size, DISCOM_DISTRICTS.length);
  assert.equal(hasDistricts("Kerala"), true);
});

test("district choices follow the state, and a district of another state is refused", () => {
  assert.equal(canonicalState(" gujarat "), G);
  assert.equal(canonicalDistrict(G, "Vadodara"), "Vadodara");
  assert.equal(canonicalDistrict("Kerala", "Vadodara"), null);
  assert.equal(canonicalDistrict("Haryana", "Vadodara"), null);
  assert.equal(isLocation({ state: G, district: "Anand" }), true);
  assert.equal(isLocation({ state: "", district: "Anand" }), false);
  assert.equal(isLocation({ state: G, district: "" }), false);
});

test("names are matched without case, spaces, hyphens or doubled vowels, and by known alternate spellings", () => {
  assert.equal(canonicalDistrict(G, " BARODA "), "Vadodara");
  assert.equal(canonicalDistrict(G, "gir-somnath"), "Gir Somnath");
  assert.equal(canonicalDistrict(G, "Ahmadabad"), "Ahmedabad");
  assert.equal(canonicalDistrict(G, "Kachchh"), "Kutch");
  assert.equal(fold("  Chhota  Udepur "), fold("chhota-udepur"));
});

test("settlement rule: the district's own name is a city, anything else a village", () => {
  assert.deepEqual(ruleSettlement({ state: G, district: "Vadodara", city: "  vadodara " }), { type: "urban", basis: "district" });
  assert.deepEqual(ruleSettlement({ state: G, district: "Vadodara", city: "Baroda" }), { type: "urban", basis: "district" });
  assert.deepEqual(ruleSettlement({ state: G, district: "Vadodara", city: "Karjan" }), { type: "rural", basis: "assumed" });
});

test("settlement resolver: district name needs no lookup; the geocoder decides otherwise, only inside the chosen district; failure falls back to the rule", async () => {
  const answer = (rows) => async () => ({ ok: true, json: async () => rows });
  const row = (addresstype, district, name) => ({ addresstype, name, address: { state_district: district } });
  const calls = [];
  const never = async (...a) => { calls.push(a); throw new Error("must not be called"); };
  assert.deepEqual(await resolveSettlement({ state: G, district: "Vadodara", city: "Vadodara" }, never), urban);
  assert.equal(calls.length, 0);
  assert.deepEqual(await resolveSettlement({ state: G, district: "Vadodara", city: "Karjan" }, answer([row("village", "Surat", "Karjan"), row("town", "Vadodara", "Karjan")])), { type: "urban", basis: "geocoder" });
  assert.deepEqual(await resolveSettlement({ state: G, district: "Surat", city: "Kamrej" }, answer([row("village", "Surat", "Kamrej")])), { type: "rural", basis: "geocoder" });
  // the only match is in a different district: not used
  assert.deepEqual(await resolveSettlement({ state: G, district: "Anand", city: "Rampura" }, answer([row("village", "Patan", "Rampura")])), { type: "rural", basis: "assumed" });
  // the service is down: the first rule, marked as assumed, and not remembered
  assert.deepEqual(await resolveSettlement({ state: G, district: "Kheda", city: "Nadiad" }, never), { type: "rural", basis: "assumed" });
});

test("place suggestions are limited to the chosen state and need three letters", async () => {
  const feature = (name, state) => ({ properties: { name, state } });
  const fake = async () => ({ ok: true, json: async () => ({ features: [feature("Karjan", G), feature("Karjan", G), feature("Karjat", "Maharashtra")] }) });
  assert.deepEqual(await suggestPlaces(G, "Karj", fake), ["Karjan"]);
  assert.deepEqual(await suggestPlaces(G, "Ka", fake), []);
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
