import test from "node:test";
import assert from "node:assert/strict";
import { fillBlanks, missingItems, rejectReason } from "../lib/entries.js";
import { calculate } from "../lib/server/calculate.js";
import { listSpecies, speciesPlan, SpeciesInputError } from "../lib/server/species.js";
import speciesData from "../data/tree-species.json" with { type: "json" };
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

const D = 586.136; // House 2's remaining debit
const plan = (strategy, speciesIds, debit = D) => speciesPlan({ strategy, debit, speciesIds });
const rateOf = (id) => speciesData.species.find((x) => x.id === id).co2PerTreePerTwoMonths;

test("species dataset: seven active species, supplied rates, nothing unconfirmed or rate-less", () => {
  const rates = Object.fromEntries(speciesData.species.map((x) => [x.scientificName, x.co2PerTreePerTwoMonths]));
  assert.deepEqual(rates, { "Terminalia catappa": 4.75, "Ficus benghalensis": 11.67, "Monoon longifolium": 4.04, "Phoenix dactylifera": 11.19,
    "Peltophorum pterocarpum": 5.25, "Mangifera indica": 9.51, "Azadirachta indica": 11.49 });
  assert.equal(new Set(speciesData.species.map((x) => x.id)).size, 7);
  for (const x of speciesData.species) {
    for (const field of ["id", "commonName", "scientificName", "reportingPeriod", "source", "methodology", "verification"]) assert.ok(x[field], `${x.id}.${field}`);
    assert.equal(x.reportingPeriod, "2 months");
    assert.ok("publicationYear" in x);
  }
  assert.deepEqual(speciesData.excluded.map((x) => x.scientificName), ["Prosopis juliflora", "Samanea saman"]);
  assert.ok(speciesData.excluded.every((x) => !("co2PerTreePerTwoMonths" in x)));
  assert.equal(listSpecies().species.length, 7);
});

test("trees only, one species: covers the whole debit", () => {
  const p = plan("trees-only", ["neem"]);
  assert.deepEqual([p.target, p.speciesCount, p.species[0].treesRequired, f(p.species[0].sequestration), f(p.totals.surplus), p.totals.coversTarget], [D, 1, 52, "597.48", "11.34", true]);
});

test("trees only, several species: equal carbon share, each rounded up", () => {
  const ids = ["neem", "banyan", "date-palm"];
  const p = plan("trees-only", ids);
  assert.ok(Math.abs(p.share - D / 3) < 1e-12);
  assert.deepEqual(p.species.map((x) => x.treesRequired), [18, 17, 18]);
  for (const x of p.species) assert.equal(x.treesRequired, Math.ceil(D / 3 / rateOf(x.id) - 1e-9));
  assert.deepEqual([p.totals.trees, f(p.totals.sequestration), f(p.totals.surplus)], [53, "606.63", "20.49"]);
  assert.ok(Math.abs(p.totals.sequestration - p.species.reduce((a, x) => a + x.sequestration, 0)) < 1e-9);
});

test("solar + trees: the tree portion is half the debit; one and several species", () => {
  const one = plan("solar-trees", ["neem"]);
  assert.deepEqual([one.target, one.species[0].treesRequired, f(one.species[0].sequestration), f(one.totals.surplus)], [D / 2, 26, "298.74", "5.67"]);
  const two = plan("solar-trees", ["neem", "mango"]);
  assert.deepEqual([two.species.map((x) => x.treesRequired), two.totals.trees, f(two.totals.sequestration), f(two.totals.surplus)], [[13, 16], 29, "301.53", "8.46"]);
  assert.equal(plan("trees-only", ["neem"]).target, 2 * plan("solar-trees", ["neem"]).target);
});

test("species plans do not depend on each other or change the footprint result", () => {
  assert.deepEqual(plan("trees-only", ["neem"]), plan("trees-only", ["neem"]));
  assert.notDeepEqual(plan("trees-only", ["neem"]).species, plan("solar-trees", ["neem"]).species);
  assert.equal(plan("trees-only", ["neem", "mango"]).species[0].treesRequired, plan("trees-only", ["mango", "neem"]).species[1].treesRequired);
  const before = JSON.stringify(calc(HOUSE_2));
  plan("trees-only", ["neem"]); plan("solar-trees", ["mango"]);
  assert.equal(JSON.stringify(calc(HOUSE_2)), before);
  assert.equal(calc(HOUSE_2).recommendations.treesOnly.count, 118);
});

test("exact multiples do not gain a plant from floating-point noise", () => {
  assert.equal(plan("trees-only", ["banyan"], 11.67 * 10).species[0].treesRequired, 10);
  assert.equal(plan("trees-only", ["banyan"], 0.001).species[0].treesRequired, 1);
});

test("species plans reject invalid input", () => {
  const ok = { strategy: "trees-only", debit: 100, speciesIds: ["neem"] };
  const bad = [{ ...ok, strategy: "solar-only" }, { ...ok, strategy: undefined }, { ...ok, strategy: "__proto__" }, { ...ok, debit: 0 }, { ...ok, debit: -5 },
    { ...ok, debit: "100" }, { ...ok, debit: NaN }, { ...ok, debit: Infinity }, { ...ok, debit: 1e13 }, { ...ok, speciesIds: [] }, { ...ok, speciesIds: "neem" },
    { ...ok, speciesIds: undefined }, { ...ok, speciesIds: ["neem", "neem"] }, { ...ok, speciesIds: ["oak"] }, { ...ok, speciesIds: [5] }, { ...ok, speciesIds: ["__proto__"] },
    { ...ok, speciesIds: ["vilayati-babul"] }, { ...ok, speciesIds: ["rain-tree"] }, { ...ok, speciesIds: ["unconfirmed"] }];
  for (const input of bad) assert.throws(() => speciesPlan(input), SpeciesInputError, JSON.stringify(input));
});
