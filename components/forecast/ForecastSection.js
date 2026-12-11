"use client";

import { useEffect, useState } from "react";
import { kg, num } from "@/components/results/format";
import { DEFAULT_YEARS, seedlingsError, yearsError } from "@/lib/forecast-inputs";
import ForecastChart from "./ForecastChart";
import ForecastInputs from "./ForecastInputs";
import GrowthPanel from "./GrowthPanel";

const BOX = "rounded-2xl border border-[#E1EAE3] px-4 py-3 text-[13px] leading-normal";

// Calculations happen in /api/forecast. Inputs are not saved anywhere.
function useForecast(debit, seedlings, years) {
  const [state, setState] = useState({ key: null });
  const [attempt, setAttempt] = useState(0);
  const valid = !seedlingsError(seedlings) && years !== "" && !yearsError(years);
  const key = valid ? `${debit}|${seedlings}|${years}|${attempt}` : null;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/forecast", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            netDebitPerTwoMonths: debit,
            seedlings: seedlings === "" ? null : Number(seedlings),
            years: Number(years),
          }),
          signal: controller.signal,
        });
        const body = await response.json();
        setState(response.ok ? { key, data: body } : { key, error: body.error });
      } catch (error) {
        if (error.name !== "AbortError") setState({ key, error: "The server could not be reached." });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, debit, seedlings, years]);

  const current = key && state.key === key ? state : {};
  return { valid, data: current.data ?? null, error: current.error ?? null, retry: () => setAttempt((n) => n + 1) };
}

function summaryTiles(seedlings, data) {
  const entered = seedlings !== "" && !seedlingsError(seedlings);
  const s = data?.summary;
  const waiting = !data ? "—" : !entered && data.data.status !== "pending" ? "Enter seedlings" : "Awaiting data";
  const kgValue = (v) => (v === null || v === undefined ? null : `${kg(v)} kg`);
  return [
    ["Initial seedlings", entered ? num(Number(seedlings)) : "Not entered"],
    ["Predicted surviving trees", s?.survivingTrees == null ? null : num(Math.floor(s.survivingTrees + 1e-9))],
    ["Total projected sequestration", kgValue(s?.totalSequestration)],
    ["Estimated Net Zero year", !s || s.netZeroStatus === "unknown" ? null
      : s.netZeroStatus === "reached" ? `Year ${s.netZeroYear}` : `Not within ${data.assumptions.years} years`],
    ["Remaining debit at end", s?.remainingBalance == null ? null
      : s.remainingBalance > 0 ? `${kg(s.remainingBalance)} kg` : "None",
      s?.remainingBalance < 0 ? `Surplus ${kg(-s.remainingBalance)} kg` : null],
  ].map(([term, value, hint]) => ({ term, value, hint, waiting }));
}

function notice(seedlings, data) {
  if (!data) return null;
  const { status, coveredYears } = data.data;
  if (data.summary.netZeroStatus === "not-reached") return `Net Zero is not reached within ${data.assumptions.years} years.`;
  if (data.summary.netZeroStatus === "reached") return null;
  if (status === "pending") return "Verified growth data has not been supplied, so there is no tree line, Net Zero year or remaining debit yet. Only household emissions are projected.";
  if (status === "partial") return `Growth data covers only ${coveredYears} years, so later years are left blank.`;
  return seedlings === "" ? "Enter the number of seedlings to see the tree line." : null;
}

export default function ForecastSection({ debit }) {
  const [seedlings, setSeedlings] = useState("");
  const [years, setYears] = useState(String(DEFAULT_YEARS));
  const { valid, data, error, retry } = useForecast(debit, seedlings, years);
  const message = notice(seedlings, data);

  const basis = [
    ["Net debit today", `${kg(debit)} kg CO₂e / 2 months`, "After existing solar and trees"],
    ["Yearly household emissions", data ? `${kg(data.assumptions.annualEmissions)} kg CO₂e` : "2-month figure × 6", "2-month figure × 6"],
    ["Household emission growth", "0% a year", "Assumption"],
  ];

  return (
    <section aria-labelledby="forecast-title" className="flex flex-col gap-6 rounded-[28px] border-2 border-leaf/50 bg-surface p-5 shadow-soft sm:p-7">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-bold text-primary">Looking ahead</span>
        <h2 id="forecast-title" className="font-heading text-2xl font-extrabold text-forest">Tree growth forecast</h2>
        <p className="text-sm text-muted">When could newly planted seedlings catch up with your household’s emissions?</p>
      </div>

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
        {basis.map(([term, value, hint]) => (
          <div key={term} className="flex flex-col gap-0.5 rounded-2xl bg-[#EAF3E3] px-4 py-3">
            <dt className="text-xs text-muted">{term}</dt>
            <dd className="font-bold text-forest tabular-nums">{value}</dd>
            <dd className="text-xs text-muted">{hint}</dd>
          </div>
        ))}
      </dl>

      <ForecastInputs seedlings={seedlings} years={years} onSeedlings={setSeedlings} onYears={setYears} />
      <GrowthPanel data={data?.data ?? null} />

      {error ? (
        <div role="alert" className={`${BOX} flex flex-wrap items-center justify-between gap-3`}>
          <span><strong className="text-forest">The forecast could not be calculated.</strong> {error}</span>
          <button type="button" onClick={retry} className="min-h-11 cursor-pointer rounded-full bg-forest px-5 font-semibold text-white">Try again</button>
        </div>
      ) : data ? (
        <>
          <ForecastChart series={data.series} netZeroYear={data.summary.netZeroYear} />
          {message && <p className={`${BOX} bg-[#FBFCFA] text-muted`}>{message}</p>}
        </>
      ) : (
        <p role="status" className={`${BOX} flex h-40 items-center justify-center text-center text-muted`}>
          {!valid ? "Enter a forecast duration and correct any highlighted entry to see the graph." : "Preparing the forecast…"}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {summaryTiles(seedlings, data).map(({ term, value, hint, waiting }) => (
          <div key={term} className="flex flex-col justify-between gap-2 rounded-2xl border-[1.5px] border-[#E1EAE3] px-3.5 py-3 last:max-lg:col-span-2">
            <dt className="text-xs text-muted">{term}</dt>
            <dd className={value ? "text-lg font-bold break-words text-forest tabular-nums" : "text-[13px] font-semibold text-[#5C4A0E]"}>
              {value ?? waiting}
            </dd>
            {hint && <dd className="text-xs text-muted tabular-nums">{hint}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}
