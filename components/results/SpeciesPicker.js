"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { useEffect, useId, useState } from "react";
import speciesData from "@/data/tree-species.json";
import { kg, num } from "./format";

const PER = "kg CO₂e / 2 months";
const LABELS = {
  "trees-only": "Target: 100% of the remaining debit",
  "solar-trees": "Tree portion target: 50% of the remaining debit",
};

// Expandable species chooser. Every figure comes from POST /api/species. Each instance keeps its own selection.
export default function SpeciesPicker({ strategy, debit, onPlan, initialChosen = [], onChosen }) {
  const t = useT();
  const panelId = useId();
  const [open, setOpen] = useState(initialChosen.length > 0);
  const [chosen, setChosen] = useState(initialChosen);
  const [state, setState] = useState({ key: null });
  const [attempt, setAttempt] = useState(0);
  const key = chosen.length ? `${strategy}|${debit}|${chosen.join(",")}|${attempt}` : null;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch("/api/species", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ strategy, debit, speciesIds: chosen }),
          signal: controller.signal,
        });
        const body = await response.json();
        setState(response.ok ? { key, plan: body } : { key, error: body.error });
      } catch (error) {
        if (error.name !== "AbortError") setState({ key, error: "The server could not be reached." });
      }
    })();
    return () => controller.abort();
  }, [key, strategy, debit, chosen]);

  const toggle = (id) => setChosen((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  const current = key && state.key === key ? state : {};
  const plan = current.plan ?? (key ? state.plan : null);
  const loading = key && !current.plan && !current.error;

  useEffect(() => onChosen?.(strategy, chosen), [onChosen, strategy, chosen]);

  // Hand the plan on screen to the report.
  const onScreen = chosen.length && !current.error ? (plan ?? null) : null;
  useEffect(() => onPlan?.(strategy, onScreen), [onPlan, strategy, onScreen]);

  return (
    <div className="flex flex-col gap-3">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border-[1.5px] border-primary bg-surface px-4 text-left text-[15px] font-semibold text-primary transition hover:bg-[#EAF3E3] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-leaf">
        <span>{t("Choose Tree Species")}{chosen.length > 0 && <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-white">{chosen.length}</span>}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={`flex-none transition-transform duration-300 ${open ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
      </button>

      <div id={panelId} inert={!open} aria-hidden={!open}
        className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? "1fr" : "0fr" }}>
        <div className="min-h-0 overflow-hidden">
          <fieldset className="flex flex-col gap-2 pb-1">
            <legend className="mb-2 text-[13px] text-muted">{t("Select one or more. The target is shared equally between the species you choose.")}</legend>
            {speciesData.species.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-start gap-3 rounded-2xl border-[1.5px] border-[#E1EAE3] bg-surface px-3.5 py-3 transition has-[:checked]:border-primary has-[:checked]:bg-[#F1F8EB] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-leaf">
                <input type="checkbox" checked={chosen.includes(s.id)} onChange={() => toggle(s.id)} className="mt-1 size-5 flex-none cursor-pointer accent-primary" />
                <span className="flex min-w-0 flex-col">
                  <span className="font-heading text-base font-bold text-forest">{t(s.commonName)}</span>
                  <span lang="la" className="text-[13px] text-muted italic">{s.scientificName}</span>
                  <span className="text-xs text-muted tabular-nums">{kg(s.co2PerTreePerTwoMonths)} {t("kg CO₂e / tree / 2 months")}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </div>
      </div>

      {current.error && (
        <p role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFF6DB] px-3.5 py-2.5 text-[13px] text-[#5C4A0E]">
          <span>{t("The plantation plan could not be calculated.")} {t(current.error)}</span>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-10 cursor-pointer rounded-full bg-forest px-4 font-semibold text-white">{t("Try again")}</button>
        </p>
      )}

      {plan && !current.error && chosen.length > 0 && (
        <section data-plan aria-label={t("Plantation plan")} aria-busy={loading ? true : undefined} className={`fade flex flex-col gap-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <p className="text-[13px] text-muted">{t(LABELS[plan.strategy])}: <strong className="text-forest tabular-nums">{kg(plan.target)} {t(PER)}</strong>
            {plan.speciesCount > 1 && <> · {t("{value} per species", { value: kg(plan.share) })}</>}</p>
          <ul className="flex flex-col gap-2">
            {plan.species.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 rounded-2xl bg-[#FBFCFA] px-3.5 py-3 ring-1 ring-[#E1EAE3]">
                <span className="flex min-w-0 flex-col">
                  <span className="font-heading text-base font-bold text-forest">{t(r.commonName)}</span>
                  <span lang="la" className="text-[13px] text-muted italic">{r.scientificName}</span>
                  <span className="text-xs text-muted tabular-nums">{kg(r.co2PerTreePerTwoMonths)} {t("kg CO₂e / tree / 2 months")}</span>
                </span>
                <span className="flex flex-none flex-col items-end text-right tabular-nums">
                  <strong className="text-xl text-forest">{num(r.treesRequired)}</strong>
                  <span className="text-xs text-muted">{t(r.treesRequired === 1 ? "plant" : "plants")}</span>
                  <span className="mt-1 text-xs text-muted">{kg(r.sequestration)} {t("kg")}</span>
                </span>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-[#EAF3E3] px-4 py-3 text-sm tabular-nums">
            <div><dt className="text-xs text-muted">{t("Total plants")}</dt><dd className="text-lg font-bold text-forest">{num(plan.totals.trees)}</dd></div>
            <div><dt className="text-xs text-muted">{t("Combined sequestration")}</dt><dd className="text-lg font-bold text-forest">{kg(plan.totals.sequestration)} {t("kg")}</dd></div>
            <div><dt className="text-xs text-muted">{t("Surplus beyond the target")}</dt><dd className="font-bold text-forest">{kg(plan.totals.surplus)} {t("kg")}</dd></div>
            <div><dt className="text-xs text-muted">{t("Covers the target?")}</dt><dd className="font-bold text-forest">{t(plan.totals.coversTarget ? "Yes, estimated" : "No")}</dd></div>
          </dl>
        </section>
      )}
    </div>
  );
}
