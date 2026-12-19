// The Khoj K-Means household model (k = 5), applied in JavaScript. Pure functions: no I/O.
// The numbers in data/khoj-kmeans-model.json are exported from Khoj_Model_Charts/kmeans_pipeline.joblib
// (Khoj_Model_Charts/export_model_json.py); they hold no household data.
// A household is treated exactly as train_kmeans.py does: cap each feature at its training 95th percentile,
// standardise, then take the nearest centroid. The model is not retrained on the uploaded data.
import model from "../../data/khoj-kmeans-model.json" with { type: "json" };

// From train_kmeans.py: the solar offset per kWp for two months, the tree factor, and the 80% solar / 20% trees split.
const SOLAR_PER_KWP = 120 * 1.02 * 2;
const TREE_PER_TREE = 5;

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const mean = (xs) => (xs.length ? sum(xs) / xs.length : 0);

// Linear-interpolated percentile (the same rule as numpy and the boxplot in the model's chart).
function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const at = (sorted.length - 1) * p;
  const lo = Math.floor(at), hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

/** The model's five numbers for one household, from its calculation result. */
export function featuresOf(result) {
  const emissions = Object.fromEntries(result.sources.map((s) => [s.key, s.emissions]));
  return [emissions.kwh ?? 0, emissions.wood ?? 0, (emissions.petrol ?? 0) + (emissions.diesel ?? 0) + (emissions.cng ?? 0), result.sequestration.solar, result.sequestration.trees];
}

/** Cluster number (0-4) and PCA position of one row of the five features. */
export function predict(features) {
  const z = features.map((x, i) => (Math.min(x, model.caps[i]) - model.mean[i]) / model.scale[i]);
  let best = 0, bestDistance = Infinity;
  model.centers.forEach((c, id) => {
    const d = sum(c.map((v, i) => (z[i] - v) ** 2));
    if (d < bestDistance) { best = id; bestDistance = d; }
  });
  const project = (v) => model.pcaComponents.map((row) => sum(row.map((w, i) => w * (v[i] - model.pcaMean[i]))));
  return { cluster: best, pca: project(z) };
}

function boxOf(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const q1 = percentile(s, 0.25), q3 = percentile(s, 0.75), reach = 1.5 * (q3 - q1);
  const inside = s.filter((v) => v >= q1 - reach && v <= q3 + reach);
  return { min: inside[0], q1, median: percentile(s, 0.5), q3, max: inside[inside.length - 1], outliers: s.filter((v) => v < q1 - reach || v > q3 + reach) };
}

/**
 * Runs the model on the households' calculation results (one per household, as from calculate()).
 * Only households that entered some consumption are modelled. Returns what the three charts and the cluster table need:
 * per cluster, the households, the mean emissions by source, the net debit spread and the model's suggestion;
 * and, for the scatter chart, each household's anonymous position (no id, no name).
 */
export function applyModel(results) {
  const modelled = results.filter((r) => !["none", "no-consumption"].includes(r.status));
  const rows = modelled.map((result) => {
    const { cluster, pca } = predict(featuresOf(result));
    const emissions = Object.fromEntries(result.sources.map((s) => [s.key, s.emissions]));
    const net = result.gross - result.sequestration.total; // signed: below zero is a surplus
    const owed = Math.max(net, 0);
    return {
      cluster, pca, net, emissions, solar: result.sequestration.solar, trees: result.sequestration.trees, gross: result.gross,
      solarKwp: owed > 0 ? Math.ceil(((0.8 * owed) / SOLAR_PER_KWP) * 2) / 2 : 0,
      treeCount: owed > 0 ? Math.ceil((0.2 * owed) / TREE_PER_TREE) : 0,
    };
  });
  const clusters = model.clusters.map(({ id, persona, strategy }) => {
    const own = rows.filter((r) => r.cluster === id);
    const avg = (pick) => mean(own.map(pick));
    return {
      id, persona, strategy, households: own.length, share: rows.length ? own.length / rows.length : 0,
      mean: {
        grid: avg((r) => r.emissions.kwh), lpg: avg((r) => r.emissions.lpg), png: avg((r) => r.emissions.png), firewood: avg((r) => r.emissions.wood),
        vehicle: avg((r) => r.emissions.petrol + r.emissions.diesel + r.emissions.cng), solar: avg((r) => r.solar), trees: avg((r) => r.trees),
        gross: avg((r) => r.gross), net: avg((r) => r.net),
      },
      suggestedSolarKwp: avg((r) => r.solarKwp),
      suggestedTrees: avg((r) => r.treeCount),
      box: boxOf(own.map((r) => r.net)),
    };
  });
  // Where each centroid sits in the same two-dimensional picture.
  const centroids = model.centers.map((c, id) => ({ id, pca: model.pcaComponents.map((row) => sum(row.map((w, i) => w * (c[i] - model.pcaMean[i])))) }));
  return {
    k: model.k,
    trainedOn: model.trainedOn,
    evaluation: model.evaluation,
    variance: model.pcaVariance.slice(0, 2),
    households: rows.length,
    clusters,
    centroids,
    points: rows.map((r) => [Number(r.pca[0].toFixed(4)), Number(r.pca[1].toFixed(4)), r.cluster]),
  };
}
