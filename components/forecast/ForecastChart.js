"use client";

import { useState } from "react";
import { kg } from "@/components/results/format";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

// A round number at or above the largest value, for the top of the axis.
function niceMax(value) {
  if (value <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 4, 5, 8, 10].find((m) => m * unit >= value) * unit;
}

function xTicks(years) {
  const step = Math.max(1, Math.ceil(years / 5));
  const list = [];
  for (let y = 0; y < years; y += step) list.push(y);
  if (list.length > 1 && years - list.at(-1) < step / 2) list.pop();
  return [...list, years];
}

function Legend({ colour, label, dashed = false }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className={`w-6 border-t-[3px] ${colour} ${dashed ? "border-dashed" : ""}`} />
      {label}
    </li>
  );
}

// series comes from /api/forecast. A null sequestration value is simply not drawn.
export default function ForecastChart({ series, netZeroYear }) {
  const [active, setActive] = useState(null);
  const years = series.length - 1;
  const top = niceMax(Math.max(...series.map((p) => Math.max(p.cumulativeEmissions, p.cumulativeSequestration ?? 0))));
  const x = (year) => (year / years) * 100;
  const y = (value) => 100 - (value / top) * 100;
  const line = (key) => series.filter((p) => p[key] !== null).map((p) => `${x(p.year)},${y(p[key])}`).join(" ");
  const hasTreeLine = series.some((p) => p.year > 0 && p.cumulativeSequestration !== null);
  const point = active === null ? null : series[Math.min(active, years)];

  function pick(event) {
    const box = event.currentTarget.getBoundingClientRect();
    setActive(Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * years));
  }

  function key(event) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    setActive((a) => Math.min(years, Math.max(0, (a ?? 0) + move)));
  }

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-lg font-bold text-forest">Tree Growth vs Household Carbon Emissions</h3>
        <ul className="flex flex-wrap gap-4 text-xs text-muted">
          <Legend colour="border-forest" label="Household emissions" />
          <Legend colour="border-leaf" label={hasTreeLine ? "Tree sequestration" : "Tree sequestration (awaiting data)"} dashed />
        </ul>
      </figcaption>

      <div className="flex gap-1.5">
        <span className="rotate-180 self-center text-xs text-muted [writing-mode:vertical-rl]">Cumulative CO₂e (kg)</span>
        <div aria-hidden="true" className="relative mt-3 h-64 w-10 flex-none text-right text-xs text-muted tabular-nums sm:h-72">
          {[0, 0.25, 0.5, 0.75, 1].map((p) => (
            <span key={p} className="absolute right-0 translate-y-1/2" style={{ bottom: `${p * 100}%` }}>{compact.format(top * p)}</span>
          ))}
        </div>
        <div className="mr-2 min-w-0 flex-1 pt-3">
          <div tabIndex={0} role="group" aria-label="Forecast graph. Use the left and right arrow keys to read each year."
            onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setActive(null)} onKeyDown={key} onBlur={() => setActive(null)}
            className="relative h-64 touch-pan-y border-b-2 border-l-2 border-[#C5D6CB] focus-visible:outline-3 focus-visible:outline-leaf sm:h-72">
            {[25, 50, 75, 100].map((p) => (
              <span key={p} aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-[#E1EAE3]" style={{ bottom: `${p}%` }} />
            ))}
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" fill="none">
              <polyline data-line="emissions" points={line("cumulativeEmissions")} stroke="#173D32" strokeWidth="3" vectorEffect="non-scaling-stroke" />
              {hasTreeLine && (
                <polyline data-line="trees" points={line("cumulativeSequestration")} stroke="#8BBF63" strokeWidth="3" strokeDasharray="7 5" vectorEffect="non-scaling-stroke" />
              )}
            </svg>

            {netZeroYear !== null && (
              <>
                <span aria-hidden="true" className="absolute inset-y-0 border-l-2 border-primary" style={{ left: `${x(netZeroYear)}%` }} />
                <span className={`absolute top-1 rounded-full bg-primary px-2.5 py-1 text-xs font-bold whitespace-nowrap text-white ${x(netZeroYear) > 50 ? "-translate-x-full" : ""}`}
                  style={{ left: `${x(netZeroYear)}%` }}>Net Zero: year {netZeroYear}</span>
                <span aria-hidden="true" className="absolute size-3.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-primary"
                  style={{ left: `${x(netZeroYear)}%`, bottom: `${100 - y(series[netZeroYear].cumulativeSequestration)}%` }} />
              </>
            )}

            {point && (
              <>
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 border-l border-dashed border-muted" style={{ left: `${x(point.year)}%` }} />
                {[["cumulativeEmissions", "bg-forest"], ["cumulativeSequestration", "bg-leaf"]].map(([k, colour]) => point[k] !== null && (
                  <span key={k} aria-hidden="true" className={`pointer-events-none absolute size-3 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white ${colour}`}
                    style={{ left: `${x(point.year)}%`, bottom: `${100 - y(point[k])}%` }} />
                ))}
                <div role="status" className={`pointer-events-none absolute top-10 z-10 w-max rounded-xl border border-[#E1EAE3] bg-surface px-3 py-2 text-xs shadow-soft ${x(point.year) > 50 ? "-translate-x-[calc(100%+8px)]" : "translate-x-2"}`}
                  style={{ left: `${x(point.year)}%` }}>
                  <strong className="block text-forest">Year {point.year}</strong>
                  <span className="block tabular-nums">Emissions: {kg(point.cumulativeEmissions)} kg</span>
                  <span className="block tabular-nums">Trees: {point.cumulativeSequestration === null ? "awaiting data" : `${kg(point.cumulativeSequestration)} kg`}</span>
                </div>
              </>
            )}
          </div>
          <div aria-hidden="true" className="relative h-5 text-xs text-muted tabular-nums">
            {xTicks(years).map((t) => (
              <span key={t} className="absolute top-1 -translate-x-1/2" style={{ left: `${x(t)}%` }}>{t}</span>
            ))}
          </div>
          <p className="mt-1 text-center text-xs text-muted">Years since plantation</p>
        </div>
      </div>
    </figure>
  );
}
