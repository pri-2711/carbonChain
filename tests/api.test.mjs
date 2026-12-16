// Needs a running server with .env.local: npm run build && npm start, then npm run test:api.
import test from "node:test";
import assert from "node:assert/strict";
import { HOUSE_1, HOUSE_2 } from "./factors.mjs";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import writeExcelFile from "write-excel-file/node";
import { HEADER } from "../lib/server/workbook.js";
import { makePdf } from "./make-pdf.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const send = async (path, body, method = "POST") => {
  const response = await fetch(BASE + path, {
    method, headers: { "content-type": "application/json" },
    body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const calculate = (values) => send("/api/calculate", { values });

test("pages respond", async () => {
  for (const path of ["/", "/home", "/assess", "/assess/community", "/calculator", "/plantation"]) assert.equal((await fetch(BASE + path)).status, 200, path);
});

test("calculate with live Supabase factors", async () => {
  const one = await calculate(HOUSE_1);
  const two = await calculate(HOUSE_2);
  assert.deepEqual([one.status, one.body.net.toFixed(2), two.body.net.toFixed(2)], [200, "1891.23", "586.14"]);
  assert.equal(two.body.recommendations.combined.trees.count, 59);
});

test("calculate rejects bad requests", async () => {
  for (const body of ["not json", "{}", { values: [] }, { values: "x" }, "null"]) {
    assert.equal((await send("/api/calculate", body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await send("/api/calculate", null, "GET")).status, 405);
  const odd = await calculate({ cng: { toString: 1 }, kwh: "100" });
  assert.deepEqual([odd.status, odd.body.gross], [200, 102]);
});

test("species list: six active species, none excluded", async () => {
  const response = await fetch(BASE + "/api/species");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.species.map((x) => x.id), ["indian-almond", "banyan", "false-ashoka", "date-palm", "mango", "neem"]);
  assert.equal(JSON.stringify(body).includes("Prosopis"), false);
});

test("species plan for both strategies", async () => {
  const net = (await calculate(HOUSE_2)).body.net;
  const trees = await send("/api/species", { strategy: "trees-only", debit: net, speciesIds: ["neem", "mango"] });
  const mix = await send("/api/species", { strategy: "solar-trees", debit: net, speciesIds: ["neem"] });
  assert.deepEqual([trees.status, trees.body.totals.trees, trees.body.totals.coversTarget], [200, 57, true]);
  assert.deepEqual([mix.status, mix.body.species[0].treesRequired], [200, 26]);
});

test("species plan rejects bad requests", async () => {
  const good = { strategy: "trees-only", debit: 10, speciesIds: ["neem"] };
  const bad = ["not json", "null", [1], { ...good, strategy: "x" }, { ...good, debit: 0 }, { ...good, debit: -1 }, { ...good, speciesIds: [] },
    { ...good, speciesIds: ["neem", "neem"] }, { ...good, speciesIds: ["rain-tree"] }, { ...good, speciesIds: [1] }];
  for (const body of bad) assert.equal((await send("/api/species", body)).status, 400, JSON.stringify(body));
  assert.equal((await send("/api/species", null, "GET")).status, 200);
  assert.equal((await send("/api/species", null, "DELETE")).status, 405);
});

const upload = async (bytes, name = "bill.pdf") => {
  const form = new FormData();
  if (bytes) form.append("file", new Blob([bytes]), name);
  const response = await fetch(BASE + "/api/bill", { method: "POST", body: form });
  return { status: response.status, body: await response.json().catch(() => null) };
};

test("bill upload reads a text PDF", async () => {
  const r = await upload(makePdf(["TEST FIXTURE BILL", "Billing Period: 01-09-2026 to 31-10-2026", "Units Consumed: 412", "Net Amount Payable Rs. 2,845.50"]));
  assert.deepEqual([r.status, r.body.source, r.body.fields.unitsKwh.value, r.body.fields.period.days, r.body.fields.amountPayable.value], [200, "pdf-text", 412, 61, 2845.5]);
  const amountOnly = await upload(makePdf(["TEST FIXTURE BILL", "Net Amount Payable Rs. 2,845.50"]));
  assert.deepEqual([amountOnly.status, amountOnly.body.fields.unitsKwh], [200, null]);
});

test("bill upload rejects bad files", async () => {
  const cases = [[null, 400, "no_file"], [Buffer.from("hello, not an image"), 415, "unsupported_type"], [Buffer.alloc(0), 400, "no_file"],
    [Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(100)]), 400, "unreadable"], [Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200)]), 400, "unreadable"],
    [makePdf(["x"]), 422, "scanned_pdf"], [makePdf(["Units Consumed: 1 and more text here"], 4), 400, "too_many_pages"], [Buffer.alloc(5 * 1024 * 1024 + 1, 1), 413, "too_large"]];
  for (const [bytes, status, code] of cases) {
    const r = await upload(bytes);
    assert.deepEqual([r.status, r.body?.code], [status, code], code);
  }
  assert.equal((await send("/api/bill", "{}")).status, 400);
  assert.equal((await send("/api/bill", null, "GET")).status, 405);
});

test("calculate applies the panel default and fuel estimates", async () => {
  const r = await calculate({ kwh: "100", panels: "4", petrolSpend: "1000", petrolPrice: "100" });
  assert.deepEqual([r.status, r.body.solarCapacityKwp, r.body.sources.find((s) => s.key === "petrol").quantity, r.body.defaultedFields.length], [200, 1.4, 10, 1]);
});

test("organisations are public and carry their sources", async () => {
  const body = await (await fetch(BASE + "/api/organisations")).json();
  assert.equal(body.organisations.length, 3);
  assert.ok(body.organisations.every((o) => o.sources.length));
});


const sheet = (rows) => writeExcelFile([{ sheet: "Households", data: [HEADER, ...rows.map((r) => HEADER.map((h) => r[h] ?? null))] }]).toBuffer();
const DETAILS = { kind: "village", name: "Testpur", district: "Anand", state: "Gujarat", period: "2026-11-01" };
const uploadSheet = async (buffer, mode, details = DETAILS, name = "households.xlsx") => {
  const form = new FormData();
  form.set("mode", mode);
  form.set("file", new Blob([buffer]), name);
  for (const [k, v] of Object.entries(mode === "calculate" ? details : {})) form.set(k, v);
  const response = await fetch(BASE + "/api/community", { method: "POST", body: form });
  return { status: response.status, headers: response.headers, body: await response.json().catch(() => null) };
};
const ROWS = [
  { household_id: "SECRET-1", locality: "North", electricity_kwh: 1680, lpg_cylinders: 2, firewood_kg: 40, petrol_litres: 10 },
  { household_id: "SECRET-2", locality: "North", electricity_kwh: 1424, lpg_cylinders: 1, firewood_kg: 30, petrol_litres: 40, solar_panels: 12, panel_wp: 350, trees: 5 },
  { household_id: "SECRET-2", electricity_kwh: 5 },
  { household_id: "SECRET-3", electricity_kwh: -1 },
];

test("the template downloads as an Excel file and is not cached", async () => {
  const response = await fetch(BASE + "/api/community/template");
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition"), /attachment; filename=.*\.xlsx/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual([bytes[0], bytes[1]], [0x50, 0x4b]);
});

test("community upload: validate reports every problem row, then calculate adds up the valid ones", async () => {
  const buffer = await sheet(ROWS);
  const check = await uploadSheet(buffer, "validate");
  assert.equal(check.status, 200);
  assert.deepEqual(check.body.summary, { rows: 4, ready: 2, excluded: 2 });
  assert.deepEqual(check.body.errors.map((e) => [e.line, e.code]), [[4, "duplicate_household"], [5, "negative_value"]]);
  assert.equal(check.headers.get("cache-control"), "no-store");

  const result = await uploadSheet(buffer, "calculate");
  assert.equal(result.status, 200);
  const { totals, households, averages, strategies, details } = result.body;
  assert.deepEqual([households, details.name], [2, "Testpur"]);
  assert.equal(totals.gross.toFixed(2), "3530.53");
  assert.equal(totals.net.toFixed(2), "2477.37");
  assert.equal(averages.net.toFixed(2), (2477.37 / 2).toFixed(2));
  assert.ok(strategies.treesOnly && strategies.solarOnly && strategies.combined);
  assert.equal(result.body.rows.length, 2);
});

test("community upload rejects bad requests with a reason", async () => {
  const good = await sheet(ROWS.slice(0, 1));
  assert.equal((await uploadSheet(Buffer.from("household_id\nA"), "validate")).body.code, "not_xlsx");
  assert.equal((await uploadSheet(good, "calculate", { ...DETAILS, kind: "town" })).status, 400);
  assert.equal((await uploadSheet(good, "calculate", { ...DETAILS, name: "" })).body.code, "invalid_details");
  assert.equal((await uploadSheet(good, "calculate", { ...DETAILS, period: "2026-10-01" })).status, 400);
  assert.equal((await uploadSheet(good, "calculate", { ...DETAILS, state: "" })).status, 400);
  const onlyBad = await uploadSheet(await sheet([{ household_id: "X", electricity_kwh: -5 }]), "calculate");
  assert.deepEqual([onlyBad.status, onlyBad.body.code], [400, "nothing_to_calculate"]);
  assert.equal((await uploadSheet(Buffer.alloc(6 * 1024 * 1024), "validate")).status, 413);
  const noFile = await fetch(BASE + "/api/community", { method: "POST", body: new FormData() });
  assert.equal(noFile.status, 400);
  const badColumns = await uploadSheet(await writeExcelFile([{ sheet: "Households", data: [["household_id", "salary"], ["A", 1]] }]).toBuffer(), "validate");
  assert.deepEqual([badColumns.status, badColumns.body.fileError], [400, "unknown_columns"]);
});

test("privacy: uploaded rows are not returned by any other route and nothing is left on disk", async () => {
  const before = new Set(readdirSync(tmpdir()));
  await uploadSheet(await sheet(ROWS), "calculate");
  // No route lists, reads or returns an earlier upload.
  for (const path of ["/api/community", "/api/community/template?id=SECRET-1", "/uploads", "/uploads/households.xlsx", "/households.xlsx"]) {
    const response = await fetch(BASE + path);
    assert.ok(!(await response.text()).includes("SECRET-1"), path);
  }
  assert.equal((await fetch(BASE + "/api/community")).status, 405);
  const left = readdirSync(tmpdir()).filter((f) => !before.has(f) && /xlsx|upload|household/i.test(f));
  assert.deepEqual(left, []);
});

test("privacy: the community code never writes files or touches the database with household data", () => {
  for (const file of ["app/api/community/route.js", "lib/server/workbook.js", "lib/server/community.js"]) {
    const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /from "(node:)?fs|writeFile|createWriteStream|\.insert\(|\.upsert\(/, file);
  }
  const route = readFileSync(new URL("../app/api/community/route.js", import.meta.url), "utf8");
  assert.doesNotMatch(route, /console\.(log|info|warn)\(/);
  assert.equal(statSync(new URL("../public", import.meta.url), { throwIfNoEntry: false })?.isDirectory() ? readdirSync(new URL("../public", import.meta.url)).filter((f) => /xlsx|csv|upload/i.test(f)).length : 0, 0);
});

test("the removed account, dashboard and record routes are gone", async () => {
  for (const path of ["/account", "/dashboard", "/api/me", "/api/household/records", "/api/village", "/api/city", "/api/forecast"]) {
    assert.equal((await fetch(BASE + path)).status, 404, path);
  }
});

test("fuel prices: a listed city gets prices, an unlisted one gets a reason, nothing is invented", async () => {
  const ok = await (await fetch(BASE + "/api/fuel-prices?city=Surat&district=Surat")).json();
  assert.equal(ok.available, true);
  assert.ok(ok.prices.petrol > 0 && ok.prices.diesel > 0 && ok.prices.cng > 0);
  const none = await (await fetch(BASE + "/api/fuel-prices?city=Karjan&district=Vadodara")).json();
  assert.deepEqual(none, { available: false, reason: "no_data" });
  assert.equal((await (await fetch(BASE + "/api/fuel-prices")).json()).reason, "no_location");
});

test("calculate: electricity is estimated from money spent only with a known tariff, and typed units win", async () => {
  const post = async (body) => (await fetch(BASE + "/api/calculate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
  const kwh = (r) => r.sources.find((x) => x.key === "kwh");
  const estimated = await post({ values: { kwhSpend: "1900" }, tariff: "rgp-urban" });
  assert.ok(Math.abs(kwh(estimated).quantity - 500) < 0.5 && kwh(estimated).estimated === true);
  assert.equal(kwh(await post({ values: { kwh: "300", kwhSpend: "1900" }, tariff: "rgp-urban" })).quantity, 300);
  assert.equal(kwh(await post({ values: { kwhSpend: "1900" } })).quantity, 0);
  const bad = await fetch(BASE + "/api/calculate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ values: { kwhSpend: "1" }, tariff: "made-up" }) });
  assert.equal(bad.status, 400);
});

test("places: needs a place, a state and one of its districts (Haryana works like Gujarat)", async () => {
  assert.equal((await fetch(BASE + "/api/places?city=Surat&state=Gujarat")).status, 400);
  assert.equal((await fetch(BASE + "/api/places?city=Surat&state=Gujarat&district=Atlantis")).status, 400);
  assert.equal((await fetch(BASE + "/api/places?city=Gurugram&state=Haryana&district=Surat")).status, 400, "a district of another state is refused");
  assert.equal((await fetch(BASE + "/api/places?city=Gurugram&state=Atlantis&district=Gurugram")).status, 400);
});

test("report preview page is served and the old print flow and Google code are gone", async () => {
  const page = await fetch(BASE + "/report");
  assert.equal(page.status, 200);
  const html = await (await fetch(BASE + "/plantation")).text();
  assert.ok(!/GOOGLE_PLACES_API_KEY|AIza|places\.googleapis/.test(html));
});

test("location: the district's own name is a city; bad input is refused", async () => {
  const get = (q) => fetch(BASE + "/api/location?" + new URLSearchParams(q));
  assert.deepEqual(await (await get({ state: "Gujarat", district: "Vadodara", city: " vadodara " })).json(), { type: "urban", basis: "district" });
  assert.equal((await get({ state: "Gujarat", district: "Vadodara" })).status, 400);
  assert.equal((await get({ state: "Kerala", district: "Vadodara", city: "x" })).status, 400);
  assert.deepEqual(await (await fetch(BASE + "/api/location/suggest?state=Gujarat&q=Ka")).json(), { suggestions: [] });
});
