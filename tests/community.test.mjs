import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import readExcelFile from "read-excel-file/node";
import writeExcelFile from "write-excel-file/node";
import { isPeriod, periodLabel, periodOf, recentPeriods } from "../lib/period.js";
import { groupRows, summarise } from "../lib/server/aggregate.js";
import { calculate } from "../lib/server/calculate.js";
import { assess, strategies } from "../lib/server/community.js";
import { buildTemplate, checkTable, COLUMNS, HEADER, MAX_BYTES, readTable } from "../lib/server/workbook.js";
import { FIELDS } from "../lib/entries.js";
import { FACTORS, HOUSE_1, HOUSE_2 } from "./factors.mjs";

const f = (n) => n.toFixed(2);
const workbook = (rows, sheet = "Households") => writeExcelFile([{ sheet, data: [HEADER, ...rows] }]).toBuffer();
const row = (cells) => HEADER.map((h) => cells[h] ?? null);
const check = async (rows) => checkTable((await readTable(await workbook(rows.map(row)))).table);

test("two-month periods", () => {
  assert.equal(periodOf(new Date(2026, 11, 15)), "2026-11-01");
  assert.deepEqual(recentPeriods(3, new Date(2026, 1, 1)), ["2026-01-01", "2025-11-01", "2025-09-01"]);
  assert.ok(isPeriod("2026-09-01") && !isPeriod("2026-10-01") && !isPeriod(null));
  assert.equal(periodLabel("2026-11-01", "en-IN"), "November – December 2026");
});

test("village totals are the sum of the household calculations", () => {
  // Workbook rows hold the panel rating in Wp; HOUSE_2 is in the calculator's kWp.
  const rows = [HOUSE_1, { ...HOUSE_2, wp: "350" }].map((inputs, i) => ({ villageId: "v", villageName: "v", localityId: "l" + i, localityName: "l" + i, hasHousehold: true, inputs }));
  const g = groupRows(rows, FACTORS);
  assert.equal(f(g.total.gross), f(calculate(HOUSE_1, FACTORS).gross + calculate(HOUSE_2, FACTORS).gross));
  assert.deepEqual([f(g.total.gross), f(g.total.sequestration), f(g.total.net)], ["3530.53", "1053.16", "2477.37"]);
  assert.equal(summarise([]).netZero, false);
});

test("the template has the same columns as the calculator, with units and example rows", async () => {
  assert.deepEqual(COLUMNS.filter((c) => c.field).map((c) => c.field).sort(), Object.keys(FIELDS).filter((k) => k !== "kwhSpend").sort()); // the workbook has no electricity-spend column
  const sheets = await readExcelFile(await buildTemplate());
  assert.deepEqual(sheets.map((s) => s.sheet), ["Instructions", "Example", "Households"]);
  assert.deepEqual(sheets[2].data, [HEADER]);
  assert.deepEqual(sheets[1].data[0], HEADER);
  assert.equal(sheets[1].data.length, 4);
  const text = JSON.stringify(sheets[0].data);
  for (const c of COLUMNS) assert.ok(text.includes(c.column) && text.includes(c.unit), c.column);
  // The example rows pass the same checks as an upload.
  assert.deepEqual(checkTable(sheets[1].data.map((r) => r.map((c) => (c === null ? "" : String(c))))).errors, []);
});

test("valid rows are read; blanks are kept apart from an entered 0", async () => {
  const r = await check([
    { household_id: "A1", locality: "North", electricity_kwh: 320, lpg_cylinders: 2 },
    { household_id: "A2", electricity_kwh: 0 },
    { household_id: "A3", petrol_spend_inr: 1000, petrol_price_inr_per_litre: 100, solar_panels: 2 },
  ]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.ready.map((x) => x.inputs), [{ kwh: "320", lpgCylinders: "2" }, { kwh: "0" }, { petrolSpend: "1000", petrolPrice: "100", panels: "2" }]);
  assert.deepEqual(r.ready[1].blanks.sort(), ["cng", "diesel", "lpgCylinders", "petrol", "png", "wood"]);
  assert.ok(!r.ready[2].blanks.includes("petrol")); // estimated from money spent
});

test("missing, invalid, negative, duplicate and empty rows are all reported, never dropped silently", async () => {
  const r = await check([
    { household_id: "A1", electricity_kwh: 100 },
    { household_id: "a1", electricity_kwh: 50 },
    { locality: "X", electricity_kwh: 5 },
    { household_id: "B1", electricity_kwh: -4 },
    { household_id: "B2", electricity_kwh: "abc" },
    { household_id: "B3", trees: 1.5, electricity_kwh: 1 },
    { household_id: "B4", electricity_kwh: 2e9 },
    { household_id: "C1" , locality: "only locality" },
    { household_id: "C2", solar_panels: 3 },
    { household_id: "C3", cng_spend_inr: 500 },
    { household_id: "OK", electricity_kwh: 10 },
  ]);
  assert.equal(r.total, 11);
  assert.deepEqual(r.ready.map((x) => x.id), ["A1", "OK"]);
  assert.deepEqual(r.errors.map((e) => [e.line, e.code, e.column ?? ""]), [
    [3, "duplicate_household", "household_id"], [4, "missing_value", "household_id"], [5, "negative_value", "electricity_kwh"],
    [6, "invalid_value", "electricity_kwh"], [7, "invalid_value", "trees"], [8, "invalid_value", "electricity_kwh"],
    [9, "no_data", ""], [10, "no_consumption", ""], [11, "incomplete_estimate", "cng_price_inr_per_kg"]]);
  assert.equal(r.errors[0].firstLine, 2);
  assert.equal(r.ready.length + r.errors.length, r.total - 0); // every row is accounted for exactly once
});

test("bad files are refused with a reason", async () => {
  assert.equal((await readTable(Buffer.from("household_id\nA1"))).fileError, "not_xlsx");
  assert.equal((await readTable(Buffer.from("PK\u0003\u0004 not really"))).fileError, "unreadable");
  assert.equal((await readTable(Buffer.alloc(MAX_BYTES + 1))).fileError, "too_large");
  assert.equal((await readTable(await writeExcelFile([{ sheet: "A", data: [["x"]] }, { sheet: "B", data: [["y"]] }]).toBuffer())).fileError, "no_sheet");
  assert.equal(checkTable([["a", "b"], ["1", "2"]]).fileError, "missing_columns");
  assert.equal(checkTable([["household_id", "salary"], ["1", "2"]]).fileError, "unknown_columns");
  assert.equal(checkTable([["household_id", "trees", "TREES"], ["1"]]).fileError, "repeated_columns");
  assert.equal(checkTable([["household_id"]]).fileError, "no_rows");
  assert.equal(checkTable([["household_id"], ...Array.from({ length: 5001 }, (_, i) => ["h" + i])]).fileError, "too_many_rows");
});

test("a single-sheet workbook with any sheet name is accepted", async () => {
  const buffer = await writeExcelFile([{ sheet: "Sheet1", data: [HEADER, row({ household_id: "A", electricity_kwh: 1 })] }]).toBuffer();
  assert.equal(checkTable((await readTable(buffer)).table).ready.length, 1);
});

test("community totals: each household is calculated alone, then added; averages divide by households assessed", async () => {
  const r = await check([
    { household_id: "A", locality: "North", electricity_kwh: 1680, lpg_cylinders: 2, firewood_kg: 40, petrol_litres: 10 },
    { household_id: "B", locality: "North", electricity_kwh: 1424, lpg_cylinders: 1, firewood_kg: 30, petrol_litres: 40, solar_panels: 12, panel_wp: 350, trees: 5 },
    { household_id: "C", locality: "South", electricity_kwh: 300 },
  ]);
  const a = assess(r.ready, FACTORS, 0);
  const own = [HOUSE_1, HOUSE_2, { kwh: "300" }].map((h) => calculate(h, FACTORS));
  assert.equal(a.households, 3);
  assert.equal(f(a.totals.gross), f(own.reduce((n, x) => n + x.gross, 0)));
  assert.equal(f(a.totals.solar), f(own[1].sequestration.solar));
  assert.equal(f(a.totals.trees), "25.00");
  assert.equal(f(a.totals.net), f(a.totals.gross - a.totals.sequestration));
  assert.equal(f(a.averages.gross), f(a.totals.gross / 3));
  assert.equal(f(a.averages.net), f(a.totals.net / 3));
  assert.deepEqual(a.localities.map((l) => [l.name, l.households]), [["North", 2], ["South", 1]]);
  assert.equal(f(a.localities.reduce((n, l) => n + l.gross, 0)), f(a.totals.gross));
  assert.equal(f(Object.values(a.totals.categories).reduce((n, v) => n + v, 0)), f(a.totals.gross));
  assert.equal(a.rows.length, 3);
  assert.deepEqual([a.distribution.inDebit, a.distribution.netZeroOrBetter], [3, 0]);
  assert.deepEqual(a.incomplete.bySource, { kwh: 0, png: 3, lpg: 1, wood: 1, petrol: 1, diesel: 3, cng: 3 });
  assert.equal(a.incomplete.householdsWithBlanks, 3);
});

test("a community total is not one household times the household count", async () => {
  const one = (await check([{ household_id: "A", electricity_kwh: 100 }])).ready;
  const two = (await check([{ household_id: "A", electricity_kwh: 100 }, { household_id: "B", electricity_kwh: 300 }])).ready;
  assert.equal(f(assess(two, FACTORS).totals.gross), f(400 * FACTORS.kwh));
  assert.notEqual(f(assess(two, FACTORS).totals.gross), f(assess(one, FACTORS).totals.gross * 2));
});

test("community strategies: trees, solar and combined, using the household formulas", () => {
  const s = strategies(1000, FACTORS);
  const perKwp = FACTORS.solar_yield * FACTORS.kwh * FACTORS.period_months;
  assert.equal(s.treesOnly.count, Math.ceil(1000 / FACTORS.tree));
  assert.equal(f(s.solarOnly.requiredKwp), f(1000 / perKwp));
  assert.equal(f(s.combined.share), "500.00");
  assert.ok(s.treesOnly.surplus >= 0 && s.solarOnly.surplus >= 0 && s.combined.surplus >= 0);
  assert.equal(strategies(0, FACTORS), null);
});

test("a community with enough offset reports its negative net and no strategies", () => {
  const a = assess([{ id: "A", locality: "", inputs: { kwh: "10", panels: "20" }, blanks: [] }], FACTORS);
  assert.equal(a.totals.netZero, true);
  assert.equal(a.totals.net, -1703.4);
  assert.equal(a.strategies, null);
});

test("village and city net debit, localities, household rows and averages preserve signed results", () => {
  const factors = { kwh: 1, png: 1, lpg: 1, wood: 1, petrol: 1, diesel: 1, cng: 1, solar_yield: 1, period_months: 1, tree: 1 };
  const assessNet = (wp, trees) => assess([{
    id: "A", locality: "Ward 1", inputs: { kwh: "1000", panels: "1", wp: String(wp * 1000), trees: String(trees) }, blanks: [],
  }], factors);
  for (const [wp, trees, expected] of [[700, 200, 100], [700, 300, 0], [800, 300, -100]]) {
    const result = assessNet(wp, trees);
    assert.equal(result.totals.net, expected);
    assert.equal(result.averages.net, expected);
    assert.equal(result.localities[0].net, expected);
    assert.equal(result.rows[0].net, expected);
  }
});

test("generic village aggregation retains a negative community net debit", () => {
  const factors = { kwh: 1, png: 1, lpg: 1, wood: 1, petrol: 1, diesel: 1, cng: 1, solar_yield: 1, period_months: 1, tree: 1 };
  const result = groupRows([{
    villageId: "v", villageName: "Village", localityId: "l", localityName: "Ward 1", hasHousehold: true,
    inputs: { kwh: "1000", panels: "1", wp: "800000", trees: "300" },
  }], factors);
  assert.equal(result.total.net, -100);
  assert.equal(result.villages[0].net, -100);
  assert.equal(result.localities[0].net, -100);
});

test("organisations: every entry has a source and at least one way to make contact", () => {
  const data = JSON.parse(readFileSync(new URL("../data/plantation-organisations.json", import.meta.url), "utf8"));
  for (const o of data.organisations) {
    assert.ok(o.name && o.location && o.sources.length && (o.phones.length || o.email), o.id);
    assert.ok(o.sources.every((s) => s.startsWith("https://")), o.id);
  }
});

