import test from "node:test";
import assert from "node:assert/strict";
import { fillBlanks, missingItems, rejectReason } from "../lib/entries.js";
import { calculate } from "../lib/server/calculate.js";
import { FACTORS, HOUSE_1, HOUSE_2 } from "./factors.mjs";

const calc = (v) => calculate(v, FACTORS);
const f = (n) => n.toFixed(2);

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
