"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { kg, num } from "@/components/results/format";
import { CARD, Notice, Table } from "./ui";

// The Khoj K-Means model's output for the uploaded households (see lib/server/khoj-model.js): a cluster table and the
// three charts of Khoj_Model_Charts, drawn from the uploaded data. All carbon figures are kg CO2e for two months.
const COLOURS = ["#66c2a5", "#fc8d62", "#8da0cb", "#e78ac3", "#a6d854"]; // the model charts' Set2 palette
const STACK = [
  ["grid", "Grid Electricity", "#4e79a7"], ["lpg", "LPG Gas", "#f28e2b"], ["firewood", "Firewood", "#e15759"], ["vehicle", "Vehicle Fuel", "#76b7b2"],
  ["png", "PNG", "#b07aa1"], ["solar", "Solar Offset", "#59a14f"], ["trees", "Tree Sequestration", "#edc948"],
];
const GRID = "#E1EAE3", INK = "#242d29", MUTED = "#55635c";

// A round scale with about `count` ticks that covers [lo, hi].
function scale(lo, hi, count = 6) {
  if (!(hi > lo)) { hi = lo + 1; }
  const raw = (hi - lo) / count, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw);
  const min = Math.floor(lo / step) * step, max = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = min; v <= max + step / 1000; v += step) ticks.push(Number(v.toFixed(6)));
  return { min, max, ticks };
}
const tick = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });

// Convex hull (monotone chain), for the cluster boundaries in the scatter chart.
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return [];
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (list) => { const out = []; for (const q of list) { while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop(); out.push(q); } out.pop(); return out; };
  return [...build(p), ...build([...p].reverse())];
}

function Frame({ width, height, margin, x, y, yLabel, xLabel, children, xTicks = true }) {
  return (
    <>
      {y.ticks.map((v) => (
        <g key={v}>
          <line x1={margin.left} x2={width - margin.right} y1={y.at(v)} y2={y.at(v)} stroke={GRID} />
          <text x={margin.left - 8} y={y.at(v) + 4} textAnchor="end" fontSize="12" fill={MUTED}>{tick(v)}</text>
        </g>
      ))}
      {xTicks && x.ticks.map((v) => (
        <g key={v}>
          <line y1={margin.top} y2={height - margin.bottom} x1={x.at(v)} x2={x.at(v)} stroke={GRID} />
          <text x={x.at(v)} y={height - margin.bottom + 18} textAnchor="middle" fontSize="12" fill={MUTED}>{tick(v)}</text>
        </g>
      ))}
      <rect x={margin.left} y={margin.top} width={width - margin.left - margin.right} height={height - margin.top - margin.bottom} fill="none" stroke="#C5D6CB" />
      {children}
      <text transform={`translate(16 ${(margin.top + height - margin.bottom) / 2}) rotate(-90)`} textAnchor="middle" fontSize="12.5" fill={INK}>{yLabel}</text>
      {xLabel && <text x={(margin.left + width - margin.right) / 2} y={height - 6} textAnchor="middle" fontSize="12.5" fill={INK}>{xLabel}</text>}
    </>
  );
}

const linear = (lo, hi, from, to) => { const f = (v) => from + ((v - lo) / (hi - lo)) * (to - from); return f; };

function ChartCard({ title, label, note, children }) {
  return (
    <section className={`${CARD} flex flex-col gap-3`} style={{ breakInside: "avoid" }}>
      <h3 className="font-heading text-lg font-bold text-forest">{title}</h3>
      <svg viewBox="0 0 760 460" role="img" aria-label={label} className="h-auto w-full" fontFamily="inherit">{children}</svg>
      {note}
    </section>
  );
}

function Legend({ items }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-forest">
      {items.map(([name, colour]) => (
        <li key={name} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3 rounded-sm" style={{ background: colour }} />{name}</li>
      ))}
    </ul>
  );
}

function Scatter({ model }) {
  const t = useT();
  const W = 760, H = 460, m = { top: 16, right: 16, bottom: 44, left: 56 };
  const pts = model.points, cen = model.centroids.map((c) => c.pca);
  const xs = [...pts.map((p) => p[0]), ...cen.map((c) => c[0])], ys = [...pts.map((p) => p[1]), ...cen.map((c) => c[1])];
  const xs_ = scale(Math.min(...xs) - 0.2, Math.max(...xs) + 0.2), ys_ = scale(Math.min(...ys) - 0.2, Math.max(...ys) + 0.2);
  const x = { ...xs_, at: linear(xs_.min, xs_.max, m.left, W - m.right) }, y = { ...ys_, at: linear(ys_.min, ys_.max, H - m.bottom, m.top) };
  return (
    <>
      <ChartCard title={t("2D PCA projection of household clusters (k=5) with cluster boundaries")}
        label={t("Scatter chart of the households on the first two principal components, coloured by cluster")}
        note={<Legend items={[...model.clusters.map((c) => [`C${c.id}: ${t(c.persona)} (n=${c.households})`, COLOURS[c.id]]), [t("dashed line = cluster boundary, X = centroid"), "#55635c"]]} />}>
        <Frame width={W} height={H} margin={m} x={x} y={y}
          yLabel={t("PC2 ({n}% variance explained)", { n: (model.variance[1] * 100).toFixed(1) })} xLabel={t("PC1 ({n}% variance explained)", { n: (model.variance[0] * 100).toFixed(1) })}>
          {model.clusters.map((c) => {
            const own = pts.filter((p) => p[2] === c.id).map((p) => [x.at(p[0]), y.at(p[1])]);
            const h = hull(own);
            return h.length ? <polygon key={c.id} points={h.map((p) => p.join(",")).join(" ")} fill={COLOURS[c.id]} fillOpacity="0.14" stroke={COLOURS[c.id]} strokeWidth="2" strokeDasharray="6 4" strokeLinejoin="round" /> : null;
          })}
          {pts.map((p, i) => <circle key={i} cx={x.at(p[0])} cy={y.at(p[1])} r="4.5" fill={COLOURS[p[2]]} stroke="#000" strokeWidth="0.5" fillOpacity="0.9" />)}
          {model.clusters.filter((c) => c.households > 0).map((c) => {
            const [cx, cy] = [x.at(model.centroids[c.id].pca[0]), y.at(model.centroids[c.id].pca[1])];
            return (
              <g key={c.id}>
                <path d={`M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}`} stroke="#000" strokeWidth="5" strokeLinecap="round" />
                <path d={`M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}`} stroke={COLOURS[c.id]} strokeWidth="3" strokeLinecap="round" />
                <rect x={cx - 14} y={cy - 30} width="28" height="18" rx="4" fill="#fff" stroke={COLOURS[c.id]} />
                <text x={cx} y={cy - 17} textAnchor="middle" fontSize="12" fontWeight="700" fill={INK}>C{c.id}</text>
              </g>
            );
          })}
        </Frame>
      </ChartCard>
    </>
  );
}

function Profile({ model }) {
  const t = useT();
  const W = 760, H = 460, m = { top: 16, right: 16, bottom: 64, left: 64 };
  const used = STACK.filter(([key]) => key === "png" ? model.clusters.some((c) => c.mean.png > 0) : true);
  const positives = used.filter(([k]) => k !== "solar" && k !== "trees"), negatives = used.filter(([k]) => k === "solar" || k === "trees");
  const up = model.clusters.map((c) => positives.reduce((s, [k]) => s + c.mean[k], 0)), down = model.clusters.map((c) => negatives.reduce((s, [k]) => s + c.mean[k], 0));
  const ys_ = scale(-Math.max(...down, 0), Math.max(...up, 1));
  const y = { ...ys_, at: linear(ys_.min, ys_.max, H - m.bottom, m.top) };
  const slot = (W - m.left - m.right) / model.clusters.length, bar = slot * 0.5;
  return (
    <ChartCard title={t("Cluster carbon profile: mean emissions vs. offsets")} label={t("Stacked bar chart of the mean emissions and offsets of each cluster")}
      note={<Legend items={used.map(([, name, colour]) => [t(name), colour])} />}>
      <Frame width={W} height={H} margin={m} x={{ ticks: [] }} y={y} xTicks={false} yLabel={t("Mean kg CO₂e for two months (+ emissions, − offsets)")}>
        <line x1={m.left} x2={W - m.right} y1={y.at(0)} y2={y.at(0)} stroke="#000" />
        {model.clusters.map((c, i) => {
          const left = m.left + slot * i + (slot - bar) / 2;
          let above = 0, below = 0;
          return (
            <g key={c.id}>
              {used.map(([key, name, colour]) => {
                const negative = key === "solar" || key === "trees", v = c.mean[key];
                if (!(v > 0)) return null;
                if (negative) below += v; else above += v;
                const [top, bottom] = negative ? [y.at(-below + v), y.at(-below)] : [y.at(above), y.at(above - v)];
                return <rect key={key} x={left} y={Math.min(top, bottom)} width={bar} height={Math.abs(bottom - top)} fill={colour} stroke="#fff" strokeWidth="0.6"><title>{`${t(name)}: ${kg(negative ? -v : v)}`}</title></rect>;
              })}
              <text x={left + bar / 2} y={H - m.bottom + 18} textAnchor="middle" fontSize="12" fill={INK}>C{c.id}: {t(c.persona)}</text>
              <text x={left + bar / 2} y={H - m.bottom + 34} textAnchor="middle" fontSize="12" fill={MUTED}>(n={c.households})</text>
            </g>
          );
        })}
      </Frame>
    </ChartCard>
  );
}

function Boxes({ model }) {
  const t = useT();
  const W = 760, H = 460, m = { top: 16, right: 16, bottom: 64, left: 64 };
  const boxes = model.clusters.map((c) => c.box);
  const all = boxes.flatMap((b) => (b ? [b.min, b.max, ...b.outliers] : [])).concat(0);
  const ys_ = scale(Math.min(...all), Math.max(...all));
  const y = { ...ys_, at: linear(ys_.min, ys_.max, H - m.bottom, m.top) };
  const slot = (W - m.left - m.right) / model.clusters.length, bw = slot * 0.5;
  return (
    <ChartCard title={t("Net carbon debit distribution by cluster")} label={t("Box plot of the net carbon debit of the households in each cluster")}
      note={<Legend items={[[t("Carbon neutral (net = 0)"), "#008000"]]} />}>
      <Frame width={W} height={H} margin={m} x={{ ticks: [] }} y={y} xTicks={false} yLabel={t("Net carbon debit (kg CO₂e for two months)")}>
        <line x1={m.left} x2={W - m.right} y1={y.at(0)} y2={y.at(0)} stroke="#008000" strokeWidth="1.5" strokeDasharray="6 4" />
        {model.clusters.map((c, i) => {
          const cx = m.left + slot * i + slot / 2, b = c.box;
          return (
            <g key={c.id}>
              {b && (
                <>
                  <line x1={cx} x2={cx} y1={y.at(b.min)} y2={y.at(b.q1)} stroke="#555" />
                  <line x1={cx} x2={cx} y1={y.at(b.q3)} y2={y.at(b.max)} stroke="#555" />
                  <line x1={cx - bw / 4} x2={cx + bw / 4} y1={y.at(b.min)} y2={y.at(b.min)} stroke="#555" />
                  <line x1={cx - bw / 4} x2={cx + bw / 4} y1={y.at(b.max)} y2={y.at(b.max)} stroke="#555" />
                  <rect x={cx - bw / 2} y={y.at(b.q3)} width={bw} height={Math.max(y.at(b.q1) - y.at(b.q3), 1)} fill={COLOURS[c.id]} stroke="#555"><title>{`${t("median")}: ${kg(b.median)}`}</title></rect>
                  <line x1={cx - bw / 2} x2={cx + bw / 2} y1={y.at(b.median)} y2={y.at(b.median)} stroke="#555" strokeWidth="2" />
                  {b.outliers.map((v, j) => <circle key={j} cx={cx} cy={y.at(v)} r="4" fill="none" stroke="#555" strokeWidth="1.5" />)}
                </>
              )}
              <text x={cx} y={H - m.bottom + 18} textAnchor="middle" fontSize="12" fill={INK}>C{c.id}: {t(c.persona)}</text>
              <text x={cx} y={H - m.bottom + 34} textAnchor="middle" fontSize="12" fill={MUTED}>(n={c.households})</text>
            </g>
          );
        })}
      </Frame>
    </ChartCard>
  );
}

export default function ModelResults({ model, pointsHidden = false }) {
  const t = useT();
  if (!model) return null;
  const E = model.evaluation;
  const PER = t("kg CO₂e / 2 months");
  return (
    <section className="flex flex-col gap-4" data-khoj-model>
      <div className="flex flex-col gap-1.5">
        <h2 className="font-heading text-2xl font-extrabold text-forest">{t("Household clusters (Khoj K-Means model, k = 5)")}</h2>
        <p className="max-w-[760px] text-[15px] leading-relaxed text-muted">
          {t("The Khoj K-Means model sorts households into five groups by their grid electricity, firewood and vehicle emissions, solar offset and tree sequestration. Your households were placed in these groups with the model as it is; it was not retrained on your data.")}
        </p>
        <p className="text-[13px] text-muted">{t("Model: trained on {n} households; silhouette score {s}, Davies-Bouldin {d}.", { n: model.trainedOn, s: E.silhouette, d: E.daviesBouldin })}</p>
      </div>

      {model.households === 0 ? <Notice tone="info">{t("No household entered any consumption, so the model had nothing to group.")}</Notice> : (
        <>
          <section className={`${CARD} flex flex-col gap-3`}>
            <h3 className="font-heading text-lg font-bold text-forest">{t("Cluster summary")}</h3>
            <Table caption={t("Cluster summary")}
              head={[t("Cluster"), t("Households"), t("Share"), `${t("Mean gross emissions")}, ${PER}`, `${t("Mean net debit")}, ${PER}`, t("Suggested solar, kWp (mean)"), t("Suggested trees (mean)"), t("Recommended strategy")]}
              rows={model.clusters.map((c) => [
                <span key="n" className="inline-flex items-center gap-1.5 font-semibold"><span aria-hidden="true" className="size-3 rounded-full" style={{ background: COLOURS[c.id] }} />C{c.id}: {t(c.persona)}</span>,
                num(c.households), `${(c.share * 100).toFixed(1)}%`, c.households ? kg(c.mean.gross) : "—", c.households ? kg(c.mean.net) : "—",
                c.households ? c.suggestedSolarKwp.toFixed(2) : "—", c.households ? c.suggestedTrees.toFixed(1) : "—", <span key="s" className="block min-w-56 whitespace-normal">{t(c.strategy)}</span>,
              ])} />
            <p className="text-xs text-muted">{t("Suggested solar and trees are the model's own estimate for each household that is in debit: 80% of the debit by solar (in 0.5 kWp steps) and 20% by trees. They are not the same as the strategies above, which cover the whole village or city debit.")}</p>
          </section>

          {model.points.length > 0 ? <Scatter model={model} /> : pointsHidden ? <Notice tone="info">{t("The household scatter chart is not kept after you leave this page. Upload the file again to see it.")}</Notice> : null}
          <Profile model={model} />
          <Boxes model={model} />
        </>
      )}
    </section>
  );
}
