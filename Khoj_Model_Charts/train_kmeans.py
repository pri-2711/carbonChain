"""
Unsupervised K-Means Clustering Pipeline for the Khoj Carbon Chain Household Dataset.

Reads the 3-row multi-header Excel workbook, cleans redundant/constant columns,
aggregates transport emissions, handles extreme right-skew outliers via 95th-percentile
winsorization + z-score standardization, evaluates k=2..8, fits the final K=5 model,
and exports clustered household profiles, mitigation estimates, visualizations, and
the serialized model artifact.
"""

from pathlib import Path
import joblib
import matplotlib.pyplot as plt
import numpy as np
import openpyxl
import pandas as pd
import seaborn as sns
from scipy.spatial import ConvexHull
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import (
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent
INPUT_XLSX = BASE_DIR / "Khoj Carbon Chain Combined Data(Data ) (1).xlsx"
OUTPUT_XLSX = BASE_DIR / "khoj_kmeans_clustered.xlsx"
OUTPUT_SCATTER_PLOT = BASE_DIR / "pca_clusters_scatter.png"
OUTPUT_PROFILE_PLOT = BASE_DIR / "cluster_carbon_profile.png"
OUTPUT_BOX_PLOT = BASE_DIR / "net_carbon_boxplot.png"
OUTPUT_MODEL = BASE_DIR / "kmeans_pipeline.joblib"

# Spreadsheet conversion constants (from Excel headers/formulas):
# Solar PV offset = kWp * 120 kWh/kWp/month * 1.02 kgCO2e/kWh * 2 months = 244.8 kgCO2e / kWp / bi-month
SOLAR_OFFSET_PER_KWP_BIMONTH = 120.0 * 1.02 * 2.0  # 244.8 kgCO2e
TREE_SEQ_PER_TREE_BIMONTH = 5.0  # 5.0 kgCO2e / tree / bi-month

CLUSTER_FEATURES = [
    "Grid_Em",
    "FireWood_Em",
    "Vehicle_Em",
    "Solar_Offset",
    "Tree_Seq",
]


def load_clean_dataset(filepath: Path) -> pd.DataFrame:
    """Load the 173 household records from the multi-row header Excel sheet."""
    wb = openpyxl.load_workbook(filepath, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    # Data starts at Excel row 4 (0-based index 3); drop trailing empty rows.
    raw = pd.DataFrame(rows[3:]).dropna(how="all").reset_index(drop=True)

    df = pd.DataFrame(
        {
            "Household_ID": np.arange(1, len(raw) + 1),
            "Name": raw[0].astype(str).str.strip(),
            "Area": raw[1].astype(str).str.strip(),
            "Grid_kWh": pd.to_numeric(raw[3], errors="coerce").fillna(0.0),
            "Grid_Em": pd.to_numeric(raw[5], errors="coerce").fillna(0.0),
            "LPG_kg": pd.to_numeric(raw[6], errors="coerce").fillna(0.0),
            "LPG_Em": pd.to_numeric(raw[8], errors="coerce").fillna(0.0),
            "FireWood_kg": pd.to_numeric(raw[9], errors="coerce").fillna(0.0),
            "FireWood_Em": pd.to_numeric(raw[11], errors="coerce").fillna(0.0),
            "Petrol_L": pd.to_numeric(raw[12], errors="coerce").fillna(0.0),
            "Petrol_Em": pd.to_numeric(raw[14], errors="coerce").fillna(0.0),
            "Diesel_L": pd.to_numeric(raw[15], errors="coerce").fillna(0.0),
            "Diesel_Em": pd.to_numeric(raw[17], errors="coerce").fillna(0.0),
            "CNG_kg": pd.to_numeric(raw[18], errors="coerce").fillna(0.0),
            "CNG_Em": pd.to_numeric(raw[20], errors="coerce").fillna(0.0),
            "Gross_CO2": pd.to_numeric(raw[21], errors="coerce").fillna(0.0),
            "Solar_Panels": pd.to_numeric(raw[22], errors="coerce").fillna(0.0),
            "Solar_kWp": pd.to_numeric(raw[24], errors="coerce").fillna(0.0),
            "Solar_Offset": pd.to_numeric(raw[25], errors="coerce").fillna(0.0),
            "Existing_Trees": pd.to_numeric(raw[26], errors="coerce").fillna(0.0),
            "Tree_Seq": pd.to_numeric(raw[30], errors="coerce").fillna(0.0),
            "Total_Seq": pd.to_numeric(raw[31], errors="coerce").fillna(0.0),
            "Net_CO2": pd.to_numeric(raw[32], errors="coerce").fillna(0.0),
        }
    )
    df["Vehicle_Em"] = df["Petrol_Em"] + df["Diesel_Em"] + df["CNG_Em"]
    return df


def preprocess_features(
    df: pd.DataFrame, features: list[str], quantile_cap: float = 0.95
) -> tuple[np.ndarray, pd.Series, StandardScaler]:
    """Winsorize upper tail outliers and apply z-score standardization."""
    caps = df[features].quantile(quantile_cap)
    capped = df[features].clip(upper=caps, axis=1)
    scaler = StandardScaler()
    x_scaled = scaler.fit_transform(capped)
    return x_scaled, caps, scaler


def evaluate_k_range(x_scaled: np.ndarray, k_min: int = 2, k_max: int = 8) -> pd.DataFrame:
    """Compute Inertia, Silhouette, Davies-Bouldin, and Calinski-Harabasz across k."""
    records = []
    for k in range(k_min, k_max + 1):
        km = KMeans(n_clusters=k, random_state=42, n_init=50)
        labels = km.fit_predict(x_scaled)
        records.append(
            {
                "k": k,
                "Inertia": round(float(km.inertia_), 2),
                "Silhouette": round(float(silhouette_score(x_scaled, labels)), 4),
                "Davies_Bouldin": round(float(davies_bouldin_score(x_scaled, labels)), 4),
                "Calinski_Harabasz": round(float(calinski_harabasz_score(x_scaled, labels)), 2),
            }
        )
    return pd.DataFrame(records)


def name_clusters_semantically(df: pd.DataFrame, raw_col: str = "Raw_Cluster") -> dict[int, tuple[str, str]]:
    """Assign deterministic, domain-meaningful persona names and actions to cluster IDs."""
    stats = df.groupby(raw_col)[
        ["Grid_Em", "FireWood_Em", "Vehicle_Em", "Solar_Offset", "Tree_Seq", "Gross_CO2", "Net_CO2"]
    ].mean()

    remaining = set(stats.index)
    mapping: dict[int, tuple[str, str]] = {}

    # 1. Highest Solar Offset -> Solar Adopters
    solar_id = int(stats.loc[list(remaining), "Solar_Offset"].idxmax())
    mapping[solar_id] = (
        "Solar Adopters",
        "Benchmark adopters; maintain existing PV & minor top-up only if Net CO2 > 0",
    )
    remaining.remove(solar_id)

    # 2. Highest FireWood Emissions -> High Firewood
    fw_id = int(stats.loc[list(remaining), "FireWood_Em"].idxmax())
    mapping[fw_id] = (
        "High Firewood",
        "Priority clean-cooking transition (LPG/induction) + Solar PV & tree plantation",
    )
    remaining.remove(fw_id)

    # 3. Highest Tree Sequestration -> Tree Offsetters
    tree_id = int(stats.loc[list(remaining), "Tree_Seq"].idxmax())
    mapping[tree_id] = (
        "Tree Offsetters",
        "High tree count; add targeted rooftop Solar PV to close remaining net debit",
    )
    remaining.remove(tree_id)

    # 4. Highest Grid/Gross among remaining -> High Grid & Vehicle
    high_id = int(stats.loc[list(remaining), "Gross_CO2"].idxmax())
    mapping[high_id] = (
        "High Grid & Vehicle",
        "High-capacity rooftop Solar PV + EV / efficient mobility intervention",
    )
    remaining.remove(high_id)

    # 5. Lowest Gross/Grid -> Low Footprint
    low_id = int(remaining.pop())
    mapping[low_id] = (
        "Low Footprint",
        "Modest Solar PV (1-2 kWp) or community tree planting for net-zero",
    )
    return mapping


def compute_mitigation_suggestions(df: pd.DataFrame) -> pd.DataFrame:
    """
    Derive post-hoc Solar PV (kWp) and Tree Count estimates to offset positive Net_CO2.
    Uses a practical 80% Solar / 20% Tree split for positive net debits so recommendations
    reflect both empty columns in the original sheet.
    """
    pos_net = df["Net_CO2"].clip(lower=0.0)
    # 80% via Solar PV (rounded to 0.5 kWp steps when > 0), 20% via Trees (integer count)
    df["PostHoc_Full_Solar_Only_kWp"] = (pos_net / SOLAR_OFFSET_PER_KWP_BIMONTH).round(2)
    df["Suggested_Solar_PV_kWp_80pct"] = np.where(
        pos_net > 0,
        np.ceil((0.80 * pos_net / SOLAR_OFFSET_PER_KWP_BIMONTH) * 2) / 2.0,
        0.0,
    )
    df["Suggested_Tree_Count_20pct"] = np.where(
        pos_net > 0,
        np.ceil(0.20 * pos_net / TREE_SEQ_PER_TREE_BIMONTH).astype(int),
        0,
    )
    return df


def build_visualizations(
    df: pd.DataFrame,
    x_pca: np.ndarray,
    pca: PCA,
    scatter_path: Path,
    profile_path: Path,
    boxplot_path: Path,
) -> None:
    """Generate three standalone figures: PCA scatter with boundaries, carbon profile, and net debit boxplot."""
    sns.set_theme(style="whitegrid", font_scale=1.0)
    palette = sns.color_palette("Set2", n_colors=5)
    cluster_order = sorted(df["Cluster_ID"].unique())

    # Map C0..C4 -> simplified clear labels
    short_labels = {}
    axis_labels = []
    for cid in cluster_order:
        sub = df[df["Cluster_ID"] == cid]
        persona = sub["Cluster_Persona"].iloc[0]
        short_labels[cid] = f"C{cid}: {persona} (n={len(sub)})"
        axis_labels.append(f"C{cid}: {persona}\n(n={len(sub)})")

    # 1. Standalone 2D PCA Scatter Plot with Convex Hull Cluster Boundaries
    fig, ax = plt.subplots(figsize=(10, 7.5))
    df_plot = df.copy()
    df_plot["PC1"] = x_pca[:, 0]
    df_plot["PC2"] = x_pca[:, 1]

    for idx, cid in enumerate(cluster_order):
        sub = df_plot[df_plot["Cluster_ID"] == cid]
        pts = sub[["PC1", "PC2"]].to_numpy()
        color = palette[idx]

        # Shaded convex hull + crisp boundary outline to highlight cluster extent & overlaps
        if len(pts) >= 3:
            hull = ConvexHull(pts)
            hull_pts = pts[hull.vertices]
            closed_hull = np.vstack([hull_pts, hull_pts[0]])
            ax.fill(
                closed_hull[:, 0],
                closed_hull[:, 1],
                color=color,
                alpha=0.14,
                zorder=1,
            )
            ax.plot(
                closed_hull[:, 0],
                closed_hull[:, 1],
                color=color,
                linestyle="--",
                linewidth=2.0,
                alpha=0.95,
                zorder=2,
            )

        ax.scatter(
            sub["PC1"],
            sub["PC2"],
            s=65,
            alpha=0.9,
            color=color,
            edgecolor="black",
            linewidth=0.5,
            label=short_labels[cid],
            zorder=3,
        )

        # Plot cluster centroid marker with C# tag
        cx, cy = pts[:, 0].mean(), pts[:, 1].mean()
        ax.scatter(
            cx,
            cy,
            marker="X",
            s=170,
            color=color,
            edgecolor="black",
            linewidth=1.2,
            zorder=4,
        )
        ax.text(
            cx,
            cy + 0.11,
            f"C{cid}",
            fontsize=10,
            fontweight="bold",
            ha="center",
            va="bottom",
            bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor=color, alpha=0.88),
            zorder=5,
        )

    var_exp = pca.explained_variance_ratio_ * 100
    ax.set_ylim(-2.35, 3.45)
    ax.set_xlabel(f"PC1 ({var_exp[0]:.1f}% variance explained)")
    ax.set_ylabel(f"PC2 ({var_exp[1]:.1f}% variance explained)")
    ax.set_title("2D PCA Projection of Household Clusters (k=5) with Cluster Boundaries", fontweight="bold", pad=12)
    ax.legend(loc="upper left", fontsize=9.0, frameon=True, title="Clusters (dashed = boundary, X = centroid)")
    plt.tight_layout()
    plt.savefig(scatter_path, dpi=200, bbox_inches="tight")
    plt.close(fig)

    # 2. Standalone Cluster Mean Carbon Breakdown Bar Chart
    fig, ax = plt.subplots(figsize=(10.5, 6.5))
    comp_cols = ["Grid_Em", "LPG_Em", "FireWood_Em", "Vehicle_Em", "Solar_Offset", "Tree_Seq"]
    means = df.groupby("Cluster_ID")[comp_cols].mean().loc[cluster_order]
    means_plot = means.rename(
        columns={
            "Grid_Em": "Grid Electricity",
            "LPG_Em": "LPG Gas",
            "FireWood_Em": "Firewood",
            "Vehicle_Em": "Vehicle Fuel",
            "Solar_Offset": "Solar Offset",
            "Tree_Seq": "Tree Sequestration",
        }
    )
    means_plot["Solar Offset"] = -means_plot["Solar Offset"]
    means_plot["Tree Sequestration"] = -means_plot["Tree Sequestration"]
    means_plot.plot(
        kind="bar",
        stacked=True,
        ax=ax,
        color=["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948"],
        edgecolor="white",
        linewidth=0.5,
    )
    ax.axhline(0, color="black", linewidth=1.0, label="_nolegend_")
    ax.set_xticks(range(len(cluster_order)))
    ax.set_xticklabels(axis_labels, rotation=0, fontsize=9.5)
    ax.set_xlabel("")
    ax.set_ylabel("Mean Bi-Monthly CO2e (kgCO2e)\n(+ Emissions / - Sequestration)")
    ax.set_title("Cluster Carbon Profile: Mean Emissions vs. Offsets", fontweight="bold", pad=12)
    ax.legend(
        loc="upper right",
        fontsize=9,
        ncol=2,
        frameon=True,
    )
    plt.tight_layout()
    plt.savefig(profile_path, dpi=200, bbox_inches="tight")
    plt.close(fig)

    # 3. Standalone Net CO2 Debit Distribution Boxplot
    fig, ax = plt.subplots(figsize=(10.5, 6.5))
    sns.boxplot(
        data=df,
        x="Cluster_ID",
        y="Net_CO2",
        hue="Cluster_ID",
        order=cluster_order,
        palette=palette,
        ax=ax,
        showfliers=True,
        legend=False,
    )
    ax.axhline(0, color="green", linestyle="--", linewidth=1.4, label="Carbon Neutral (Net = 0)")
    ax.set_ylim(-1600, 3600)
    ax.set_xticks(range(len(cluster_order)))
    ax.set_xticklabels(axis_labels, rotation=0, fontsize=9.5)
    ax.set_xlabel("Note: 1 extreme outlier at 7,458 kgCO2e in C1 is above the y-axis limit")
    ax.set_ylabel("Net Carbon Debit (kgCO2e / bi-month)")
    ax.set_title("Net Carbon Debit Distribution by Cluster", fontweight="bold", pad=12)
    ax.legend(loc="upper right", fontsize=9.5, frameon=True)
    plt.tight_layout()
    plt.savefig(boxplot_path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    df = load_clean_dataset(INPUT_XLSX)
    x_scaled, caps, scaler = preprocess_features(df, CLUSTER_FEATURES, quantile_cap=0.95)
    eval_df = evaluate_k_range(x_scaled, k_min=2, k_max=8)

    # Final model: k=5
    k_opt = 5
    kmeans = KMeans(n_clusters=k_opt, random_state=42, n_init=50)
    df["Raw_Cluster"] = kmeans.fit_predict(x_scaled)

    persona_map = name_clusters_semantically(df, "Raw_Cluster")
    # Reorder Cluster_ID 0..4 cleanly by canonical order
    ordered_raw_ids = sorted(
        persona_map.keys(),
        key=lambda rid: [
            "Low Footprint",
            "High Grid & Vehicle",
            "High Firewood",
            "Tree Offsetters",
            "Solar Adopters",
        ].index(persona_map[rid][0]),
    )
    reindex_map = {old: new for new, old in enumerate(ordered_raw_ids)}
    df["Cluster_ID"] = df["Raw_Cluster"].map(reindex_map)
    df["Cluster_Persona"] = df["Raw_Cluster"].map(lambda r: persona_map[r][0])
    df["Recommended_Strategy"] = df["Raw_Cluster"].map(lambda r: persona_map[r][1])
    df.drop(columns=["Raw_Cluster"], inplace=True)

    df = compute_mitigation_suggestions(df)

    # 2D PCA for visualization
    pca = PCA(n_components=2, random_state=42)
    x_pca = pca.fit_transform(x_scaled)
    df["PCA_1"] = np.round(x_pca[:, 0], 4)
    df["PCA_2"] = np.round(x_pca[:, 1], 4)

    # Build cluster summary table
    profile_cols = [
        "Grid_Em",
        "LPG_Em",
        "FireWood_Em",
        "Vehicle_Em",
        "Gross_CO2",
        "Solar_Offset",
        "Tree_Seq",
        "Total_Seq",
        "Net_CO2",
        "Suggested_Solar_PV_kWp_80pct",
        "Suggested_Tree_Count_20pct",
    ]
    profiles = (
        df.groupby(["Cluster_ID", "Cluster_Persona", "Recommended_Strategy"])[profile_cols]
        .agg(["count", "mean", "median"])
    )
    # Flatten summary cleanly
    summary_rows = []
    for (cid, persona, strat), grp in df.groupby(["Cluster_ID", "Cluster_Persona", "Recommended_Strategy"]):
        row = {
            "Cluster_ID": cid,
            "Cluster_Persona": persona,
            "Households": len(grp),
            "Share_Pct": round(len(grp) / len(df) * 100, 1),
            "Recommended_Strategy": strat,
        }
        for col in profile_cols:
            row[f"{col}_Mean"] = round(grp[col].mean(), 2)
            row[f"{col}_Median"] = round(grp[col].median(), 2)
        summary_rows.append(row)
    summary_df = pd.DataFrame(summary_rows).sort_values("Cluster_ID")

    # Export Excel workbook
    with pd.ExcelWriter(OUTPUT_XLSX, engine="openpyxl") as writer:
        df.to_excel(writer, sheet_name="Clustered_Households", index=False)
        summary_df.to_excel(writer, sheet_name="Cluster_Profiles", index=False)
        eval_df.to_excel(writer, sheet_name="Model_Evaluation_k2_to_8", index=False)

    # Save model artifact
    joblib.dump(
        {
            "features": CLUSTER_FEATURES,
            "winsorize_caps_95pct": caps.to_dict(),
            "scaler": scaler,
            "kmeans": kmeans,
            "raw_to_ordered_cluster_id": reindex_map,
            "cluster_personas": {reindex_map[r]: v for r, v in persona_map.items()},
            "pca": pca,
            "eval_metrics": eval_df,
        },
        OUTPUT_MODEL,
    )

    build_visualizations(
        df,
        x_pca,
        pca,
        OUTPUT_SCATTER_PLOT,
        OUTPUT_PROFILE_PLOT,
        OUTPUT_BOX_PLOT,
    )

    print("=== Evaluation Metrics (k=2..8) ===")
    print(eval_df.to_string(index=False))
    print("\n=== Final Cluster Profiles (k=5) ===")
    cols_show = [
        "Cluster_ID",
        "Cluster_Persona",
        "Households",
        "Share_Pct",
        "Grid_Em_Mean",
        "FireWood_Em_Mean",
        "Vehicle_Em_Mean",
        "Solar_Offset_Mean",
        "Tree_Seq_Mean",
        "Gross_CO2_Mean",
        "Net_CO2_Mean",
        "Net_CO2_Median",
    ]
    print(summary_df[cols_show].to_string(index=False))
    print(
        f"\nSaved outputs:\n- {OUTPUT_XLSX}\n- {OUTPUT_SCATTER_PLOT}\n- {OUTPUT_PROFILE_PLOT}\n- {OUTPUT_BOX_PLOT}\n- {OUTPUT_MODEL}"
    )


if __name__ == "__main__":
    main()
