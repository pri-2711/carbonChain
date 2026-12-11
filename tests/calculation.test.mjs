import test from "node:test";
import assert from "node:assert/strict";
import { fillBlanks, missingItems, rejectReason } from "../lib/entries.js";
import { seedlingsError, yearsError } from "../lib/forecast-inputs.js";
import { calculate } from "../lib/server/calculate.js";
import { forecast, isValidProfile } from "../lib/server/forecast.js";
import { loadGrowthProfile } from "../lib/server/growth-data.js";
import { FACTORS, HOUSE_1, HOUSE_2 } from "./factors.mjs";

const calc = (v) => calculate(v, FACTORS);
const f = (n) => n.toFixed(2);

// ARTIFICIAL numbers to exercise the arithmetic. They are not tree data and are never shipped.
const FAKE = { survivalRate: 0.5, sequestrationByAge: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], reference: "test fixture" };

test("seed.sql holds the ten approved factors", () => {
  assert.deepEqual(FACTORS, { kwh: 1.02, png: 1.88, lpg: 2.98, wood: 1.75, petrol: 2.3, diesel: 2.7, cng: 2.7, solar_yield: 120, period_months: 2, tree: 5 });
});

test("all seven sources count, each with its own factor", () => {
  const r = calc({ kwh: 1, png: 1, lpg: 1, wood: 1, petrol: 1, diesel: 1, cng: 1 });
  assert.equal(f(r.gross), "15.33");
});

test("House 1 and House 2 net balances", () => {
  assert.equal(f(calc(HOUSE_1).net), "1891.23");
  const two = calc(HOUSE_2);
  assert.deepEqual([f(two.gross), f(two.sequestration.solar), f(two.sequestration.trees), f(two.net)], ["1639.30", "1028.16", "25.00", "586.14"]);
});

test("result states depend on what was typed", () => {
  const cases = [[{}, "none"], [{ height: "3" }, "none"], [{ kwp: "5" }, "no-consumption"], [{ trees: "5" }, "no-consumption"],
    [{ kwp: "5", lpg: "-3" }, "no-consumption"], [{ kwh: "0" }, "zero-reported"], [{ kwh: "240", kwp: "1" }, "net-zero"],
    [{ kwh: "0", kwp: "5" }, "net-negative"], [{ kwh: "100" }, "debit"]];
  for (const [input, status] of cases) assert.equal(calc(input).status, status, JSON.stringify(input));
  const offsetsOnly = calc({ kwp: "5", trees: "5" });
  assert.deepEqual([offsetsOnly.net, offsetsOnly.progress, offsetsOnly.recommendations], [null, null, null]);
});

test("invalid entries are excluded and named", () => {
  const r = calc({ kwh: "100", lpg: "-3", petrol: "1,5", panels: "1.5", diesel: "9".repeat(400), cng: { toString: 1 }, png: true });
  assert.equal(r.gross, 102);
  assert.deepEqual(r.invalidFields.map((x) => x.key).sort(), ["cng", "diesel", "lpg", "panels", "petrol", "png"]);
});

test("entry helpers", () => {
  assert.equal(rejectReason("kwh", "-1"), "Negative values are not allowed.");
  assert.equal(fillBlanks({ kwh: "5" }).lpg, "0");
  assert.equal(missingItems(fillBlanks({})).length, 0);
});

test("solar capacity: entered total above zero wins, otherwise panels x Wp", () => {
  assert.equal(calc({ panels: "12", wp: "350", kwp: "0" }).solarCapacityKwp, 4.2);
  assert.equal(calc({ panels: "12", wp: "350", kwp: "5" }).solarCapacityKwp, 5);
});

test("three strategies for House 2", () => {
  const { solarOnly, treesOnly, combined } = calc(HOUSE_2).recommendations;
  assert.deepEqual([solarOnly.panels, solarOnly.actualKwp, f(solarOnly.offset)], [7, 2.45, "599.76"]);
  assert.deepEqual([treesOnly.count, treesOnly.sequestration, f(treesOnly.surplus)], [118, 590, "3.86"]);
  assert.deepEqual([combined.solar.panels, f(combined.solar.offset), combined.trees.count, f(combined.offset), f(combined.surplus)], [4, "342.72", 59, "637.72", "51.58"]);
});

test("three strategies for House 1, with and without panel wattage", () => {
  const without = calc(HOUSE_1).recommendations;
  assert.deepEqual([without.solarOnly.panels, f(without.solarOnly.offset), without.treesOnly.count, f(without.combined.offset)], [null, "1892.30", 379, "1897.38"]);
  const withWp = calc({ ...HOUSE_1, wp: "350" }).recommendations;
  assert.deepEqual([withWp.solarOnly.panels, withWp.combined.solar.panels, withWp.combined.trees.count], [23, 12, 190]);
});

test("panel rounding does not add a panel", () => {
  assert.equal(calc({ kwh: "240", wp: "100" }).recommendations.solarOnly.panels, 10);
  assert.equal(calc({ kwh: String((1.995 * 244.8) / 1.02), wp: "333" }).recommendations.solarOnly.panels, 6);
});

test("no verified growth data is shipped", async () => {
  assert.equal(await loadGrowthProfile(), null);
});

test("forecast without growth data projects emissions only", () => {
  const r = forecast({ netDebitPerTwoMonths: 100, seedlings: 50, years: 3 });
  assert.deepEqual(r.series.map((p) => p.cumulativeEmissions), [0, 600, 1200, 1800]);
  assert.ok(r.series.every((p) => p.cumulativeSequestration === null && p.remainingBalance === null));
  assert.deepEqual([r.data.status, r.summary.survivingTrees, r.summary.netZeroYear, r.summary.netZeroStatus], ["pending", null, null, "unknown"]);
});

test("zero seedlings need no growth data and never reach Net Zero", () => {
  const r = forecast({ netDebitPerTwoMonths: 100, seedlings: 0, years: 2 });
  assert.deepEqual([r.summary.survivingTrees, r.summary.totalSequestration, r.summary.remainingBalance, r.summary.netZeroStatus], [0, 0, 1200, "not-reached"]);
});

test("forecast arithmetic and Net Zero year", () => {
  // 100 seedlings x 0.5 = 50 trees. Emissions 60 a year. Sequestration 50, 100, 150: cumulative 50, 150, 300.
  const r = forecast({ netDebitPerTwoMonths: 10, seedlings: 100, years: 3 }, FAKE);
  assert.deepEqual(r.series.map((p) => p.annualSequestration), [0, 50, 100, 150]);
  assert.deepEqual(r.series.map((p) => p.cumulativeSequestration), [0, 50, 150, 300]);
  assert.deepEqual(r.series.map((p) => p.remainingBalance), [0, 10, -30, -120]);
  assert.deepEqual([r.summary.netZeroYear, r.summary.netZeroStatus, r.summary.survivingTrees], [2, "reached", 50]);
});

test("forecast: not reached, and data that ends early", () => {
  assert.equal(forecast({ netDebitPerTwoMonths: 1e6, seedlings: 1, years: 10 }, FAKE).summary.netZeroStatus, "not-reached");
  const r = forecast({ netDebitPerTwoMonths: 1e6, seedlings: 1, years: 12 }, FAKE);
  assert.deepEqual([r.data.status, r.data.coveredYears, r.series[11].cumulativeSequestration, r.summary.netZeroStatus], ["partial", 10, null, "unknown"]);
});

test("an invalid growth profile is ignored", () => {
  for (const bad of [{}, { ...FAKE, survivalRate: 1.2 }, { ...FAKE, sequestrationByAge: [1, -1] }, { ...FAKE, reference: " " }]) {
    assert.equal(isValidProfile(bad), false);
    assert.equal(forecast({ netDebitPerTwoMonths: 10, seedlings: 5, years: 2 }, bad).data.status, "pending");
  }
});

test("forecast input rules", () => {
  for (const ok of ["", "0", "100"]) assert.equal(seedlingsError(ok), null);
  for (const bad of ["-1", "1.5", "abc", "1000001"]) assert.ok(seedlingsError(bad), bad);
  for (const bad of ["0", "51"]) assert.ok(yearsError(bad), bad);
});
