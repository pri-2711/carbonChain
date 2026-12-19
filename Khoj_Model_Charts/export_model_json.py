"""Exports the numbers of kmeans_pipeline.joblib (no household data) to ../data/khoj-kmeans-model.json,
so the web app can apply the same model in JavaScript. Run: python export_model_json.py"""
import json
from pathlib import Path
import joblib

base = Path(__file__).resolve().parent
m = joblib.load(base / "kmeans_pipeline.joblib")
feats = m["features"]
order = {raw: new for raw, new in m["raw_to_ordered_cluster_id"].items()}
# centroid rows of the final cluster numbering C0..C4
centers = [None] * len(order)
for raw, new in order.items():
    centers[new] = [float(x) for x in m["kmeans"].cluster_centers_[raw]]
strategies = {
    "Low Footprint": "Modest Solar PV (1-2 kWp) or community tree planting for net-zero",
    "High Grid & Vehicle": "High-capacity rooftop Solar PV + EV / efficient mobility intervention",
    "High Firewood": "Priority clean-cooking transition (LPG/induction) + Solar PV & tree plantation",
    "Tree Offsetters": "High tree count; add targeted rooftop Solar PV to close remaining net debit",
    "Solar Adopters": "Benchmark adopters; maintain existing PV & minor top-up only if Net CO2 > 0",
}
clusters = []
for cid in range(len(centers)):
    persona, strategy = m["cluster_personas"][cid]
    assert strategies[persona] == strategy, (persona, strategy)
    clusters.append({"id": cid, "persona": persona, "strategy": strategy})
ev = m["eval_metrics"]
k5 = ev[ev["k"] == 5].iloc[0]
out = {
    "source": "Khoj_Model_Charts/kmeans_pipeline.joblib (train_kmeans.py)",
    "k": 5,
    "trainedOn": int(len(m["kmeans"].labels_)),
    "features": feats,
    "caps": [float(m["winsorize_caps_95pct"][f]) for f in feats],
    "mean": [float(x) for x in m["scaler"].mean_],
    "scale": [float(x) for x in m["scaler"].scale_],
    "centers": centers,
    "pcaMean": [float(x) for x in m["pca"].mean_],
    "pcaComponents": [[float(x) for x in row] for row in m["pca"].components_],
    "pcaVariance": [float(x) for x in m["pca"].explained_variance_ratio_],
    "clusters": clusters,
    "evaluation": {"silhouette": float(k5["Silhouette"]), "daviesBouldin": float(k5["Davies_Bouldin"]), "calinskiHarabasz": float(k5["Calinski_Harabasz"])},
}
(base.parent / "data" / "khoj-kmeans-model.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
print("written; trained on", out["trainedOn"], "households; k =", out["k"])
