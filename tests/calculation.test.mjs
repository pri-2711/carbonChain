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
  const r = calc({ kwh: 1, png: 1, lpgCylinders: 1, wood: 1, petrol: 1, diesel: 1, cng: 1 });
  assert.equal(f(r.gross), "54.67");
});

test("House 1 and House 2 net balances", () => {
  assert.equal(f(calc(HOUSE_1).net), "1891.23");
  const two = calc(HOUSE_2);
  assert.deepEqual([f(two.gross), f(two.sequestration.solar), f(two.sequestration.trees), f(two.net)], ["1639.30", "1028.16", "25.00", "586.14"]);
});

test("result states depend on what was typed", () => {
  const cases = [[{}, "none"], [{ panels: "4" }, "no-consumption"], [{ trees: "5" }, "no-consumption"],
    [{ trees: "5", lpgCylinders: "-3" }, "no-consumption"], [{ kwh: "0" }, "zero-reported"], [{ kwh: "240", panels: "1", wp: "1" }, "net-zero"],
    [{ kwh: "0", panels: "5", wp: "1" }, "net-negative"], [{ lpgCylinders: "1" }, "debit"]];
  for (const [input, status] of cases) assert.equal(calc(input).status, status, JSON.stringify(input));
  const offsetsOnly = calc({ panels: "5", wp: "1", trees: "5" });
  assert.deepEqual([offsetsOnly.net, offsetsOnly.progress, offsetsOnly.recommendations], [null, null, null]);
});

test("a household surplus retains its negative net debit", () => {
  const r = calc({ kwh: "10", panels: "20", wp: "0.25" });
  assert.deepEqual([f(r.net), r.status, r.recommendations], ["-1213.80", "net-negative", null]);
});

test("household net debit preserves positive, zero and negative signed results", () => {
  const factors = { kwh: 1, png: 1, lpg: 1, wood: 1, petrol: 1, diesel: 1, cng: 1, solar_yield: 1, period_months: 1, tree: 1 };
  const result = (wp, trees) => calculate({ kwh: "1000", panels: "1", wp: String(wp), trees: String(trees) }, factors);
  const positive = result(700, 200);
  const zero = result(700, 300);
  const negative = result(800, 300);
  assert.deepEqual([positive.net, positive.status], [100, "debit"]);
  assert.deepEqual([zero.net, zero.status], [0, "net-zero"]);
  assert.deepEqual([negative.net, negative.status], [-100, "net-negative"]);
});

test("LPG is entered as cylinders of 14.2 kg", () => {
  const lpg = calc({ lpgCylinders: "2.5" }).sources.find((x) => x.key === "lpg");
  assert.deepEqual([lpg.cylinders, lpg.quantity, lpg.unit, f(lpg.emissions)], [2.5, 35.5, "kg", "105.79"]);
});

test("invalid entries are excluded and named", () => {
  const r = calc({ kwh: "100", lpgCylinders: "-3", petrol: "1,5", panels: "1.5", diesel: "9".repeat(400), cng: { toString: 1 }, png: true });
  assert.equal(r.gross, 102);
  assert.deepEqual(r.invalidFields.map((x) => x.key).sort(), ["cng", "diesel", "lpgCylinders", "panels", "petrol", "png"]);
});

test("entry helpers", () => {
  assert.equal(rejectReason("kwh", "-1"), "Negative values are not allowed.");
  assert.equal(fillBlanks({ kwh: "5" }).lpgCylinders, "0");
  assert.equal(missingItems(fillBlanks({})).length, 0);
  assert.deepEqual(Object.keys(fillBlanks({})), ["kwh", "kwhSpend", "panels", "wp", "lpgCylinders", "png", "wood",
    "petrol", "petrolSpend", "petrolPrice", "diesel", "dieselSpend", "dieselPrice", "cng", "cngSpend", "cngPrice", "trees"]);
});

test("solar capacity is panels x capacity of one panel", () => {
  assert.equal(calc({ panels: "12", wp: "0.35" }).solarCapacityKwp, 4.2);
  assert.equal(calc({ panels: "12", wp: "0.35", kwp: "99" }).solarCapacityKwp, 4.2);
});

test("all three strategies are offered whenever there is a debit, with or without existing solar", () => {
  for (const input of [{ kwh: "1000" }, { kwh: "1000", wp: "0.35" }, { kwh: "1000", panels: "0" }, { kwh: "1000", panels: "4", wp: "0" }, { kwh: "1000", panels: "4", wp: "0.35" }]) {
    const rec = calc(input).recommendations;
    assert.ok(rec.treesOnly.count > 0 && rec.solarOnly.requiredKwp > 0 && rec.combined.solar.requiredKwp > 0 && rec.combined.trees.count > 0, JSON.stringify(input));
    // A panel count needs a panel rating; a typed 0 is not one.
    assert.equal(rec.solarOnly.panels === null, input.wp === "0", JSON.stringify(input));
  }
  // No debit, no strategies.
  assert.equal(calc({ kwh: "10", panels: "20" }).recommendations, null);
});

test("three strategies for House 2", () => {
  const { solarOnly, treesOnly, combined } = calc(HOUSE_2).recommendations;
  assert.deepEqual([solarOnly.panels, solarOnly.actualKwp, f(solarOnly.offset)], [7, 2.45, "599.76"]);
  assert.deepEqual([treesOnly.count, treesOnly.sequestration, f(treesOnly.surplus)], [118, 590, "3.86"]);
  assert.deepEqual([combined.solar.panels, f(combined.solar.offset), combined.trees.count, f(combined.offset), f(combined.surplus)], [4, "342.72", 59, "637.72", "51.58"]);
});

test("House 1 has no solar: all three strategies use the default 3.5 kWp panel", () => {
  const { solarOnly, treesOnly, combined } = calc(HOUSE_1).recommendations;
  assert.equal(treesOnly.count, 379);
  assert.deepEqual([solarOnly.panelWp, solarOnly.panels, solarOnly.actualKwp], [3500, 3, 10.5]);
  assert.deepEqual([combined.solar.panels, combined.trees.count], [2, 190]);
});

test("panel rounding does not add a panel", () => {
  const solar = (kwh, wp) => calc({ kwh, panels: "1", wp }).recommendations.solarOnly;
  assert.equal(solar("264", "0.1").panels, 10); // debit 244.8 after one 0.1 kWp (100 Wp) panel
  assert.equal(calc({ kwh: String((1.995 * 244.8 + 0.333 * 244.8) / 1.02), panels: "1", wp: "0.333" }).recommendations.solarOnly.panels, 6);
});

test("a blank panel capacity is taken as 3.5 kWp, a typed one wins", () => {
  const blank = calc({ kwh: "1000", panels: "12" });
  assert.deepEqual([blank.solarCapacityKwp, f(blank.sequestration.solar), blank.defaultedFields], [42, "10281.60", [{ key: "wp", value: "3.5" }]]);
  assert.ok(!blank.blankFieldsCountedAsZero.includes("wp"));
  assert.equal(calc({ panels: "12", wp: "0.5" }).solarCapacityKwp, 6);
  assert.equal(calc({ panels: "12", wp: "0" }).solarCapacityKwp, 0);
  assert.equal(calc({}).status, "none"); // the default alone is not an entry
});

test("fuel is estimated from money spent only when no quantity is typed", () => {
  const source = (v, key = "petrol") => calc(v).sources.find((x) => x.key === key);
  const estimated = source({ petrolSpend: "1000", petrolPrice: "100" });
  assert.deepEqual([estimated.quantity, estimated.estimated, estimated.estimate, f(estimated.emissions)], [10, true, { spend: 1000, price: 100 }, "23.00"]);
  const actual = source({ petrol: "4", petrolSpend: "1000", petrolPrice: "100" });
  assert.deepEqual([actual.quantity, actual.estimated, actual.estimate], [4, false, undefined]);
  assert.equal(source({ petrol: "0", petrolSpend: "1000", petrolPrice: "100" }).quantity, 0); // a typed 0 is actual
  assert.equal(source({ petrol: "abc", petrolSpend: "1000", petrolPrice: "100" }).quantity, 10); // an invalid quantity is not
  assert.equal(source({ cngSpend: "150", cngPrice: "75" }, "cng").quantity, 2);
  const r = calc({ dieselSpend: "900", dieselPrice: "90" });
  assert.equal(r.status, "debit");
  assert.ok(!r.blankFieldsCountedAsZero.includes("diesel"));
});

test("an unusable estimate is reported, never guessed", () => {
  for (const v of [{ petrolSpend: "1000" }, { petrolPrice: "100" }, { petrolSpend: "1000", petrolPrice: "0" }, { petrolSpend: "1000", petrolPrice: "-1" }]) {
    const r = calc(v);
    assert.deepEqual([r.incompleteEstimates, r.sources.find((x) => x.key === "petrol").quantity], [["petrol"], 0], JSON.stringify(v));
  }
  assert.deepEqual(calc({ petrol: "5", petrolSpend: "1000" }).incompleteEstimates, []);
  assert.deepEqual(calc({}).invalidFields, []);
});

const D = 586.136; // House 2's remaining debit
const plan = (strategy, speciesIds, debit = D) => speciesPlan({ strategy, debit, speciesIds });
const rateOf = (id) => speciesData.species.find((x) => x.id === id).co2PerTreePerTwoMonths;

test("species dataset: six active species, supplied rates, nothing unconfirmed or rate-less", () => {
  const rates = Object.fromEntries(speciesData.species.map((x) => [x.scientificName, x.co2PerTreePerTwoMonths]));
  assert.deepEqual(rates, { "Terminalia catappa": 4.75, "Ficus benghalensis": 11.67, "Monoon longifolium": 4.04, "Phoenix dactylifera": 11.19,
    "Mangifera indica": 9.51, "Azadirachta indica": 11.49 });
  assert.equal(new Set(speciesData.species.map((x) => x.id)).size, 6);
  for (const x of speciesData.species) {
    for (const field of ["id", "commonName", "scientificName", "reportingPeriod", "source", "methodology", "verification"]) assert.ok(x[field], `${x.id}.${field}`);
    assert.equal(x.reportingPeriod, "2 months");
    assert.ok("publicationYear" in x);
  }
  assert.deepEqual(speciesData.excluded.map((x) => x.scientificName), ["Peltophorum pterocarpum", "Prosopis juliflora", "Samanea saman"]);
  assert.ok(speciesData.excluded.every((x) => !("co2PerTreePerTwoMonths" in x)));
  assert.equal(listSpecies().species.length, 6);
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
    { ...ok, speciesIds: ["vilayati-babul"] }, { ...ok, speciesIds: ["rain-tree"] }, { ...ok, speciesIds: ["copperpod"] }, { ...ok, speciesIds: ["unconfirmed"] }];
  for (const input of bad) assert.throws(() => speciesPlan(input), SpeciesInputError, JSON.stringify(input));
});
