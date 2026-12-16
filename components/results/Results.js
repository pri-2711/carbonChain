"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/i18n/LanguageProvider";
import Icon from "@/components/Icon";
import Methodology from "./Methodology";
import NetHero from "./NetHero";
import Recommendations from "./Recommendations";
import { Breakdown, Totals } from "./Totals";
import { FIELDS } from "@/lib/entries";
import { saveExtras, saveReport } from "@/lib/report-store";

const PANEL = "rounded-3xl bg-surface p-6 shadow-soft sm:p-8";
const OUTLINE = "min-h-12 cursor-pointer rounded-full border-[1.5px] border-[#C5D6CB] bg-surface px-7 text-[15px] font-semibold text-forest";
const SOLID = "min-h-12 cursor-pointer rounded-full bg-forest px-7 text-[15px] font-semibold text-white";

export function Loading() {
  const t = useT();
  return (
    <section role="status" className={`${PANEL} fade flex min-h-[460px] flex-col items-center justify-center gap-6 text-center`}>
      <div className="relative size-35">
        <svg className="animate-spin" width="140" height="140" viewBox="0 0 140 140" aria-hidden="true">
          <circle cx="70" cy="70" r="62" fill="none" stroke="#E4F0DA" strokeWidth="10" />
          <path d="M70 8a62 62 0 0 1 62 62" fill="none" stroke="#286B4B" strokeWidth="10" strokeLinecap="round" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center"><Icon name="leaf" size={48} /></span>
      </div>
      <h1 className="font-heading text-2xl font-bold text-forest">{t("Preparing your carbon balance")}</h1>
      <p className="text-muted">{t("Adding up emissions and sequestration")}</p>
    </section>
  );
}

export function ErrorPanel({ message, onRetry, onEdit }) {
  const t = useT();
  return (
    <section role="alert" className={`${PANEL} fade flex flex-col gap-4`}>
      <h1 className="font-heading text-2xl font-bold text-forest">{t("Nothing was calculated")}</h1>
      <p className="text-muted">{t(message)}</p>
      <div className="flex flex-wrap justify-between gap-3">
        <button type="button" onClick={onEdit} className={OUTLINE}>{t("Back to review")}</button>
        <button type="button" onClick={onRetry} className={SOLID}>{t("Try again")}</button>
      </div>
    </section>
  );
}

export default function Results({ result, values, autoFilled, onEdit, onRestart, name = "", extras = {} }) {
  const t = useT();
  const { status, invalidFields, blankFieldsCountedAsZero: blank } = result;
  const router = useRouter();
  const [plans, setPlans] = useState({}); // species plans the user built, for the report
  const [choice, setChoice] = useState(extras.choice ?? null); // the strategy button pressed
  const [chosen, setChosen] = useState(extras.chosen ?? {}); // tree species ticked, per strategy
  const keepChosen = useCallback((strategy, ids) => setChosen((old) => (JSON.stringify(old[strategy] ?? []) === JSON.stringify(ids) ? old : { ...old, [strategy]: ids })), []);
  useEffect(() => saveExtras({ choice, chosen }), [choice, chosen]); // so Back to Results from the preview shows the same choices

  // Save as PDF opens the preview page; nothing is printed or downloaded yet.
  const preview = () => {
    saveReport({ kind: "household", result, values, autoFilled: [...autoFilled], plans, strategy: choice, name });
    router.push("/report");
  };
  const keepPlan = useCallback((strategy, plan) => setPlans((old) => (old[strategy] === plan ? old : { ...old, [strategy]: plan })), []);
  return (
    <div className="fade flex flex-col gap-5">
      <p className="font-heading text-lg font-bold text-primary">{name ? t("{name}’s Carbon Footprint Report", { name }) : t("Household Carbon Footprint Report")}</p>
      {invalidFields.length > 0 && (
        <div role="alert" className="rounded-2xl border border-[#E8CF7A] bg-[#FFF6DB] px-4.5 py-3.5 text-[13px] leading-normal text-[#5C4A0E]">
          <strong>{t("Incomplete assessment.")}</strong>{" "}
          {t("These entries are not valid and were left out: {list}.", { list: invalidFields.map((f) => `${t(f.label)} (“${f.entered}”)`).join(", ") })}
        </div>
      )}

      {result.incompleteEstimates.length > 0 && (
        <p role="alert" className="rounded-2xl border border-[#E8CF7A] bg-[#FFF6DB] px-4.5 py-3.5 text-[13px] leading-normal text-[#5C4A0E]">
          <strong>{t("Incomplete assessment.")}</strong>{" "}
          {t("No quantity could be estimated for: {list}. Enter the quantity instead.", { list: result.incompleteEstimates.map((k) => t(FIELDS[k].short)).join(", ") })}
        </p>
      )}

      {status === "none" ? (
        <section className={`${PANEL} flex flex-col items-start gap-3`}>
          <h1 className="font-heading text-3xl font-extrabold text-forest">{t("No usage entered")}</h1>
          <p className="text-muted">{t("There is nothing to assess yet. Add your electricity or fuel use to see a carbon balance.")}</p>
        </section>
      ) : status === "no-consumption" ? (
        <>
          <section className={`${PANEL} flex flex-col items-start gap-3`}>
            <h1 className="font-heading text-3xl font-extrabold text-forest">{t("No consumption entered")}</h1>
            <p className="text-muted">{t("Your offsets are shown below. Add your electricity or fuel use to get a net carbon balance.")}</p>
          </section>
          <Totals result={result} offsetsOnly />
        </>
      ) : (
        <>
          <NetHero result={result} />
          {blank.length > 0 && <p className="text-[13px] text-muted">{t("Blank fields counted as 0: {n}", { n: blank.length })}</p>}
          <Totals result={result} />
          <Breakdown sources={result.sources} />
          {status !== "zero-reported" && <Recommendations result={result} onPlan={keepPlan} choice={choice} onChoice={setChoice} chosen={chosen} onChosen={keepChosen} />}
        </>
      )}

      <Methodology result={result} />
      <p className="text-[13px] text-muted">{t("Save as PDF opens a preview where you can name the file before downloading.")}</p>

      <div className="flex flex-wrap justify-between gap-3">
        <button type="button" onClick={onEdit} className={OUTLINE}>{t("Edit my entries")}</button>
        <button type="button" data-save-pdf onClick={preview} className={OUTLINE}>{t("Save as PDF")}</button>
        <button type="button" onClick={onRestart} className={SOLID}>{t("Start a new calculation")}</button>
      </div>

    </div>
  );
}
