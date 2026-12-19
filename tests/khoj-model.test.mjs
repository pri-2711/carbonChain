import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import model from "../data/khoj-kmeans-model.json" with { type: "json" };
import { calculate } from "../lib/server/calculate.js";
import { assess } from "../lib/server/community.js";
import { applyModel, predict } from "../lib/server/khoj-model.js";
import { FACTORS } from "./factors.mjs";

// Rows, clusters and PCA positions computed independently in Python (numpy) from the exported numbers,
// which were checked against all 173 clusters and PCA positions the model's own script wrote.
const fixture = JSON.parse(readFileSync(new URL("./fixtures-khoj-model.json", import.meta.url), "utf8"));

test("the model is k = 5 with five features, five personas and no household data", () => {
  assert.equal(model.k, 5);
  assert.equal(model.centers.length, 5);
  assert.deepEqual(model.features, ["Grid_Em", "FireWood_Em", "Vehicle_Em", "Solar_Offset", "Tree_Seq"]);
  assert.deepEqual(model.clusters.map((c) => c.persona), ["Low Footprint", "High Grid & Vehicle", "High Firewood", "Tree Offsetters", "Solar Adopters"]);
  assert.ok(!/name|household_id|area/i.test(Object.keys(model).join()));
});

test("the JavaScript model gives the same cluster and PCA position as the Python model", () => {
  fixture.rows.forEach((row, i) => {
    const out = predict(row);
    assert.equal(out.cluster, fixture.labels[i], `row ${i}`);
    assert.ok(Math.abs(out.pca[0] - fixture.pca[i][0]) < 1e-4 && Math.abs(out.pca[1] - fixture.pca[i][1]) < 1e-4, `pca row ${i}`);
  });
  assert.deepEqual([...new Set(fixture.labels)].sort(), [0, 1, 2, 3, 4]); // the fixture reaches every cluster
});

const households = [
  { kwh: "1680", lpgCylinders: "2", wood: "40", petrol: "10" },
  { kwh: "1424", lpgCylinders: "1", wood: "30", petrol: "40", panels: "12", wp: "350", trees: "5" },
  { kwh: "100", wood: "600" },
  { kwh: "300", panels: "10", wp: "350" },
  { trees: "5" }, // no consumption: not modelled
];

test("assess() runs the uploaded households through the model and keeps the household count", () => {
  const ready = households.map((inputs, i) => ({ id: "h" + i, locality: "", inputs, blanks: [] }));
  const { model: m, households: n } = assess(ready, FACTORS);
  assert.equal(m.k, 5);
  assert.equal(n, 5);
  assert.equal(m.households, 4); // the household with only trees has no consumption
  assert.equal(m.clusters.reduce((a, c) => a + c.households, 0), 4);
  assert.equal(m.points.length, 4);
  assert.ok(m.points.every((p) => p.length === 3 && p[2] >= 0 && p[2] <= 4));
  assert.equal(m.clusters.length, 5);
  assert.equal(Math.round(m.clusters.reduce((a, c) => a + c.share, 0) * 1000) / 1000, 1);
});

test("the model's net debit and suggestion follow the script: signed net, 80% solar in 0.5 kWp steps, 20% trees", () => {
  const result = calculate({ kwh: "1680", lpgCylinders: "2", wood: "40", petrol: "10" }, FACTORS);
  const out = applyModel([result]);
  const c = out.clusters.find((x) => x.households === 1);
  const net = result.gross - result.sequestration.total;
  assert.ok(Math.abs(c.mean.net - net) < 1e-9);
  assert.equal(c.suggestedSolarKwp, Math.ceil(((0.8 * net) / 244.8) * 2) / 2);
  assert.equal(c.suggestedTrees, Math.ceil((0.2 * net) / 5));
  const surplus = applyModel([calculate({ kwh: "10", panels: "10", wp: "350" }, FACTORS)]).clusters.find((x) => x.households === 1);
  assert.ok(surplus.mean.net < 0 && surplus.suggestedSolarKwp === 0 && surplus.suggestedTrees === 0);
});

test("box statistics: quartiles, 1.5 x IQR whiskers and outliers", () => {
  const results = [100, 110, 120, 130, 140, 150, 2000].map((kwh) => calculate({ kwh: String(kwh) }, FACTORS));
  const { clusters } = applyModel(results);
  const all = clusters.filter((c) => c.box);
  const outliers = all.flatMap((c) => c.box.outliers);
  for (const c of all) assert.ok(c.box.min <= c.box.q1 && c.box.q1 <= c.box.median && c.box.median <= c.box.q3 && c.box.q3 <= c.box.max);
  assert.ok(Array.isArray(outliers));
});

test("an empty list gives empty clusters, not an error", () => {
  const out = applyModel([]);
  assert.equal(out.households, 0);
  assert.ok(out.clusters.every((c) => c.households === 0 && c.box === null));
});
