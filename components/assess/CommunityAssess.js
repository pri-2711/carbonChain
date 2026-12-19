"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { kg, kwpUp, num } from "@/components/results/format";
import { FIELDS } from "@/lib/entries";
import { isLocation } from "@/lib/geography";
import { saveProfile } from "@/lib/profile";
import { readCommunity, readSavedCommunity, saveCommunity, saveReport, saveSavedCommunity } from "@/lib/report-store";
import { periodOf } from "@/lib/period";
import StrategyTabs from "@/components/results/StrategyTabs";
import AlternativeFlow from "@/components/results/AlternativeFlow";
import LocationFields from "./LocationFields";
import ModelResults from "./ModelResults";
import { FILE_ERRORS, ROW_ERRORS } from "./messages";
import { CARD, CATEGORY_LABELS, Field, INPUT, Notice, OUTLINE, PageShell, PeriodSelect, SOLID, Stat, Table } from "./ui";

const STEPS = ["Village or city", "Details", "Upload", "Check and preview", "Results"];

function Progress({ step }) {
  const t = useT();
  return (
    <ol className="flex flex-wrap gap-2 text-[13px] font-semibold" aria-label={t("Steps")}>
      {STEPS.map((name, i) => (
        <li key={name} aria-current={i === step ? "step" : undefined}
          className={`rounded-full px-3.5 py-1.5 ${i === step ? "bg-forest text-white" : i < step ? "bg-[#D9EBC9] text-forest" : "bg-surface text-muted"}`}>
          {i + 1}. {t(name)}
        </li>
      ))}
    </ol>
  );
}

const rowProblem = (t, e) => t(ROW_ERRORS[e.code], { first: e.firstLine });
const enteredText = (t, inputs) => Object.entries(inputs).map(([k, v]) => `${t(FIELDS[k].label)} ${v}`).join(" · ");

function ErrorTable({ errors }) {
  const t = useT();
  return (
    <Table caption={t("Rows left out")} head={[t("Line"), t("Problem"), t("Column"), t("Value")]}
      rows={errors.map((e) => [e.line, rowProblem(t, e), e.column ? <code key="c" lang="en">{e.column}</code> : "—", e.value ?? "—"])} />
  );
}

function Strategies({ strategies, debit, choice, onChoice: setChoice, onPlantation }) {
  const t = useT();
  const [alt, setAlt] = useState(null); // the educational alternative whose flowchart is open; the strategy choice itself is untouched
  if (!strategies) return <p className="text-forest">{t("There is no remaining debit on these entries, so no further action is suggested.")}</p>;
  const { treesOnly, solarOnly, combined, panelWp } = strategies;
  const PER = t("kg CO₂e / 2 months");
  const remaining = (offset) => `${kg(Math.max(debit - offset, 0))} ${PER}`;
  const Card = ({ title, note, children, offset }) => (
    <article className={`${CARD} flex flex-col gap-3`}>
      <h3 className="font-heading text-xl font-bold text-forest">{title}</h3>
      <p className="text-[13px] leading-relaxed text-muted">{note}</p>
      <div className="grid grid-cols-2 gap-3">{children}</div>
      <p className="mt-auto text-[13px] text-muted">{t("Remaining debit after this strategy")}: <strong className="text-forest">{remaining(offset)}</strong></p>
    </article>
  );
  const solarStats = (s) => (
    <>
      <Stat label={t("required additional capacity, kWp")} value={kwpUp(s.requiredKwp)} />
      <Stat label={t("solar panels required")} value={num(s.panels)} hint={t("at {wp} Wp per panel", { wp: panelWp })} />
      <Stat label={`${t("estimated solar offset")}, ${t("kg CO₂e / 2 months")}`} value={kg(s.offset)} />
      <Stat label={t("surplus beyond the debit, kg CO₂e")} value={kg(s.surplus)} />
    </>
  );
  const cards = {
    treesOnly: (
      <Card title={t("Trees Only")} note={t("Plant enough established trees to cover the whole remaining debit.")} offset={treesOnly.sequestration}>
        <Stat label={t("trees required in total")} value={num(treesOnly.count)} />
        <Stat label={`${t("estimated sequestration")}, ${PER}`} value={kg(treesOnly.sequestration)} />
        <Stat label={t("surplus beyond the debit, kg CO₂e")} value={kg(treesOnly.surplus)} />
      </Card>
    ),
    solarOnly: <Card title={t("Solar Only")} note={t("Install enough additional solar capacity to cover the whole remaining debit.")} offset={solarOnly.offset}>{solarStats(solarOnly)}</Card>,
    combined: (
      <Card title={t("Both Combined (Solar + Trees)")} note={t("Each covers half of the remaining debit ({value}).", { value: `${kg(combined.share)} ${PER}` })} offset={combined.offset}>
        <Stat label={t("required additional capacity, kWp")} value={kwpUp(combined.solar.requiredKwp)} hint={t("{n} panels at {wp} Wp", { n: num(combined.solar.panels), wp: panelWp })} />
        <Stat label={t("trees required")} value={num(combined.trees.count)} />
        <Stat label={`${t("Combined offset")}, ${PER}`} value={kg(combined.offset)} />
        <Stat label={t("surplus beyond the debit, kg CO₂e")} value={kg(combined.surplus)} />
      </Card>
    ),
  };
  return (
    <div className="flex flex-col gap-4">
      <StrategyTabs choice={alt ? null : choice} onChoose={(k) => { setAlt(null); setChoice(k); }} alt={alt} onAlt={setAlt} />
      {alt && <AlternativeFlow kind={alt} onClose={() => setAlt(null)} />}
      {!alt && choice && <div role="tabpanel">{cards[choice]}</div>}
      <Link href="/plantation?from=community" data-plantation onClick={onPlantation}
        className="group flex items-center justify-between gap-4 rounded-3xl bg-forest px-6 py-5 text-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift">
        <span className="font-heading text-lg font-bold sm:text-xl">{t("Connect with Plantation Organisations & Nurseries")}</span>
        <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-leaf text-2xl text-[#10291F] transition group-hover:translate-x-1">→</span>
      </Link>
    </div>
  );
}

// The scatter chart has one point per household. Like the household-wise rows, those points are kept on screen only.
const stripPoints = (model) => (model ? { ...model, points: [], pointsHidden: model.points.length > 0 || model.pointsHidden } : model);

function Results({ data, onEdit, onAgain, initialChoice = null }) {
  const t = useT();
  const [allRows, setAllRows] = useState(false); // the household-wise table shows 5 rows until See more
  const router = useRouter();
  const [choice, setChoice] = useState(initialChoice);
  // So Back to Results from the preview shows the same page. Kept in this tab only, and without household rows or the values
  // from rejected rows: those exist on screen only.
  // The full result, with household-wise rows and chart points, stays on this device so it is there after leaving or refreshing.
  useEffect(() => { saveSavedCommunity({ data: { ...data, errors: data.errors.map(({ value, ...rest }) => rest) }, choice }); }, [data, choice]);
  useEffect(() => saveCommunity({ data: { ...data, rows: [], errors: data.errors.map(({ value, ...rest }) => rest), rowsHidden: data.rows.length > 0 || data.rowsHidden, model: stripPoints(data.model) }, choice }), [data, choice]);
  const preview = () => { saveReport({ kind: data.details.kind === "city" ? "city" : "village", data: { ...data, rows: [], errors: data.errors.map(({ value, ...rest }) => rest), model: stripPoints(data.model) }, strategy: choice }); /* the report holds totals only */ router.push("/report"); };
  const { totals, averages } = data;
  const unit = t("kg CO₂e");
  const percent = totals.progress === null ? null : Math.floor(totals.progress * 100);
  const largest = Math.max(...Object.values(totals.categories), 1e-9);
  const name = data.details.name;
  return (
    <div className="fade flex flex-col gap-5">
      <section className="flex flex-col gap-3 rounded-[28px] bg-forest p-6 text-white">
        <span className="text-sm font-semibold text-[#CFE6BE]">{t(data.details.kind === "city" ? "City" : "Village")}: <span lang="en">{name}</span></span>
        <span className="text-sm font-semibold text-[#CFE6BE]">{t("Total net carbon debit")}</span>
        <strong className="font-heading text-5xl font-extrabold tabular-nums">{kg(totals.net)} <span className="text-base font-semibold text-[#CFE6BE]">{unit} · {t("2 months")}</span></strong>
        <span className="self-start rounded-full bg-leaf px-4 py-1.5 text-[13px] font-bold text-[#10291F]">{t(totals.netZero ? "Net Zero reached for this period" : "Not yet Net Zero")}</span>
        {percent !== null && (
          <div className="flex items-center gap-3">
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#2E5A4B]" role="img" aria-label={t("Net Zero progress: {n}% of gross emissions offset", { n: percent })}>
              <div className="h-full rounded-full bg-leaf" style={{ width: `${percent}%` }} />
            </div>
            <span className="text-sm font-bold">{percent}%</span>
          </div>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("Total households assessed")} value={num(data.households)} hint={data.excludedRows ? t("{n} rows left out", { n: data.excludedRows }) : undefined} />
        <Stat label={t("Total gross emissions")} value={kg(totals.gross)} hint={unit} />
        <Stat label={t("Total solar offset")} value={kg(totals.solar)} hint={`${unit} · ${num(totals.solarHouseholds)} ${t("households")}`} />
        <Stat label={t("Total existing-tree sequestration")} value={kg(totals.trees)} hint={`${unit} · ${t("{n} trees", { n: num(totals.treeCount) })}`} />
        <Stat label={t("Average gross emissions per household")} value={kg(averages.gross)} hint={unit} />
        <Stat label={t("Average net debit per household")} value={kg(averages.net)} hint={unit} />
        <Stat label={t("Households still in debit")} value={num(data.distribution.inDebit)} />
        <Stat label={t("Households at Net Zero or better")} value={num(data.distribution.netZeroOrBetter)} />
      </div>

      <section className={`${CARD} flex flex-col gap-3`}>
        <h2 className="font-heading text-xl font-bold text-forest">{t("Emissions by category")}</h2>
        {Object.entries(totals.categories).map(([key, value]) => (
          <div key={key} className="flex items-center gap-3 text-sm">
            <span className="w-28 flex-none font-semibold">{t(CATEGORY_LABELS[key])}</span>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#EAF0EA]"><div className="h-full rounded-full bg-primary" style={{ width: `${(value / largest) * 100}%` }} /></div>
            <span className="w-24 flex-none text-right text-muted tabular-nums">{kg(value)}</span>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-2xl font-extrabold text-forest">{t("Your path to Net Zero")}</h2>
        <Strategies strategies={data.strategies} debit={totals.net} choice={choice} onChoice={setChoice}
          // The plantation page searches near the place entered under Details; the same tab is used, as in the household assessment.
          onPlantation={() => saveProfile({ city: data.details.name, state: data.details.state, district: data.details.district })} />
      </section>

      <ModelResults model={data.model} pointsHidden={data.model?.pointsHidden} />

      {data.localities.length > 1 || data.localities[0]?.name ? (
        <section className={`${CARD} flex flex-col gap-3`}>
          <h2 className="font-heading text-xl font-bold text-forest">{t("Comparison between localities")}</h2>
          <Table head={[t("Locality"), t("Households"), t("Total emissions"), t("Total reduction"), t("Remaining emissions")]}
            rows={data.localities.map((l) => [l.name || t("Not specified"), l.households, kg(l.gross), kg(l.sequestration), kg(l.net)])} />
        </section>
      ) : null}

      {data.rowsHidden && <Notice tone="info">{t("Household-wise rows are not kept after you leave this page. Upload the file again to see them.")}</Notice>}
      {!data.rowsHidden && <section className={`${CARD} flex flex-col gap-3`}>
        <h2 className="font-heading text-xl font-bold text-forest">{t("Household-wise results")}</h2>
        <p className="text-xs text-muted">{t("Shown here only. The printed report contains no household-level rows.")}</p>
        <Table head={[t("Household ID"), t("Locality"), t("Total emissions"), t("Total reduction"), t("Remaining emissions")]}
          rows={(allRows ? data.rows : data.rows.slice(0, 5)).map((r) => [r.id, r.locality || "—", kg(r.gross), kg(r.sequestration), kg(r.net ?? 0)])} />
        {data.rows.length > 5 && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" data-rows-toggle aria-expanded={allRows} onClick={() => setAllRows(!allRows)} className={`${OUTLINE} min-h-10 px-5 text-sm`}>{t(allRows ? "Show less" : "See more")}</button>
            <span className="text-xs text-muted">{t("Showing {a} of {b} households", { a: allRows ? data.rows.length : 5, b: data.rows.length })}</span>
          </div>
        )}
      </section>}

      {data.errors.length > 0 && (
        <section className={`${CARD} flex flex-col gap-3`}>
          <h2 className="font-heading text-xl font-bold text-forest">{t("Rows not assessed")}</h2>
          <ErrorTable errors={data.errors} />
        </section>
      )}

      <p className="text-[13px] text-muted">{t("Save as PDF opens a preview where you can name the file before downloading.")}</p>
      <div className="flex flex-wrap justify-between gap-3">
        <button type="button" onClick={onEdit} className={OUTLINE}>{t("Change details")}</button>
        <button type="button" data-save-pdf onClick={preview} className={OUTLINE}>{t("Save as PDF")}</button>
        <button type="button" onClick={onAgain} className={SOLID}>{t("Upload a different file")}</button>
      </div>
    </div>
  );
}

export default function CommunityAssess() {
  const t = useT();
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState({ kind: "", name: "", district: "", state: "", period: periodOf() });
  const [file, setFile] = useState(null);
  const [check, setCheck] = useState(null); // { loading } | { error } | { fileError } | { summary, errors, preview }
  const [outcome, setOutcome] = useState(null); // { loading } | { error } | { data }
  const [savedName, setSavedName] = useState(null); // the village or city of the result kept on this device
  useEffect(() => setSavedName(readSavedCommunity()?.data.details.name ?? null), []);
  const input = useRef(null);
  const set = (key) => (value) => setDetails((d) => ({ ...d, [key]: value }));

  const body = (mode, picked) => {
    const form = new FormData();
    form.set("mode", mode);
    form.set("file", picked);
    if (mode === "calculate") {
      Object.entries(details).forEach(([k, v]) => form.set(k, v));
      saveProfile({ city: details.name, state: details.state, district: details.district }); // the plantation page searches near this place
    }
    return form;
  };

  async function pick(event) {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    setFile(picked);
    setCheck({ loading: true });
    try {
      const response = await fetch("/api/community", { method: "POST", body: body("validate", picked) });
      const data = await response.json();
      if (data.fileError) setCheck({ fileError: data.fileError, columns: data.columns });
      else if (!response.ok) setCheck({ error: data.code && FILE_ERRORS[data.code] ? FILE_ERRORS[data.code] : data.error });
      else setCheck(data);
    } catch {
      setCheck({ error: "The server could not be reached, so nothing was calculated. Check your connection and try again." });
    }
    setStep(3);
  }

  async function calculate() {
    setOutcome({ loading: true });
    try {
      const response = await fetch("/api/community", { method: "POST", body: body("calculate", file) });
      const data = await response.json();
      if (!response.ok) setOutcome({ error: data.code && FILE_ERRORS[data.code] ? FILE_ERRORS[data.code] : data.error });
      else { setOutcome({ data }); setStep(4); window.scrollTo(0, 0); }
    } catch {
      setOutcome({ error: "The server could not be reached, so nothing was calculated. Check your connection and try again." });
    }
  }

  const reset = () => { setFile(null); setCheck(null); setOutcome(null); setStep(2); try { sessionStorage.removeItem("carbon-chain-community-results"); } catch {} };
  // Back to Results from the report preview: show the saved result again without uploading or calculating anything.
  // Shows the result kept on this device (or, failing that, the one kept for this tab) without uploading or calculating anything.
  const showSaved = () => {
    const saved = readSavedCommunity() ?? readCommunity();
    if (!saved?.data) return false;
    setDetails(saved.data.details);
    setOutcome({ data: saved.data, choice: saved.choice });
    setStep(4);
    window.scrollTo(0, 0);
    return true;
  };
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("results") === "1") showSaved();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const detailsOk = details.kind && details.name.trim() && isLocation(details);
  const isCity = details.kind === "city";
  const loading = check?.loading || outcome?.loading;

  return (
    <PageShell title={t("Village / City Assessment")} intro={t("Upload an Excel workbook with one row per household. Each household is calculated on its own with the same method as the household calculator, then the results are added up.")}>
      <Progress step={step} />

      {step === 0 && (
        <section className={`${CARD} flex flex-col gap-5`}>
          <h2 className="font-heading text-xl font-bold text-forest">{t("Is this assessment for a village or a city?")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {[["village", "Village"], ["city", "City"]].map(([key, label]) => (
              <button key={key} type="button" onClick={() => { set("kind")(key); setStep(1); }} aria-pressed={details.kind === key}
                className={`min-h-20 cursor-pointer rounded-2xl border-2 px-6 text-left font-heading text-xl font-bold text-forest ${details.kind === key ? "border-primary bg-[#EAF3E3]" : "border-[#D5E2D8] bg-surface"}`}>
                {t(label)}
              </button>
            ))}
          </div>
          {savedName && (
            <p className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#EAF3E3] px-4 py-3 text-sm text-forest">
              <span>{t("Results kept on this device")}: <strong lang="en">{savedName}</strong></span>
              <button type="button" data-saved-results onClick={showSaved} className={`${OUTLINE} min-h-10 px-5 text-sm`}>{t("View saved results")}</button>
            </p>
          )}
          <div><Link href="/assess" data-back className={OUTLINE}>{t("Back")}</Link></div>
        </section>
      )}

      {step === 1 && (
        <form className={`${CARD} flex flex-col gap-5`} onSubmit={(e) => { e.preventDefault(); if (detailsOk) setStep(file && check?.summary ? 3 : 2); }}>
          <h2 className="font-heading text-xl font-bold text-forest">{t("Assessment details")}</h2>
          <LocationFields value={{ state: details.state, district: details.district, city: details.name }} placeLabel={isCity ? "City name" : "Village name"}
            onChange={(v) => setDetails((d) => ({ ...d, state: v.state, district: v.district, name: v.city }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <PeriodSelect value={details.period} onChange={set("period")} />
          </div>
          <div className="flex flex-wrap justify-between gap-3">
            <button type="button" onClick={() => setStep(0)} className={OUTLINE}>{t("Back")}</button>
            <button type="submit" disabled={!detailsOk} className={SOLID}>{t("Next")}</button>
          </div>
        </form>
      )}

      {step === 2 && (
        <section className={`${CARD} flex flex-col gap-5`}>
          <h2 className="font-heading text-xl font-bold text-forest">{t("Upload the household workbook")}</h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[15px] text-muted">
            <li>{t("Download the template. It has instructions, example rows and an empty Households sheet.")}</li>
            <li>{t("Enter one row per household for the two-month period. Leave a cell blank if it was not reported; type 0 if the household used none.")}</li>
            <li>{t("Do not enter names, phone numbers or addresses. Use a house number or code.")}</li>
            <li>{t("Upload the file. It is checked before anything is calculated.")}</li>
          </ol>
          <div className="flex flex-wrap gap-3">
            <a href="/api/community/template" download className={OUTLINE}>{t("Download Excel template")}</a>
            <button type="button" onClick={() => input.current.click()} disabled={loading} className={SOLID}>{t("Choose Excel file")}</button>
            <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={pick} className="sr-only" data-upload aria-label={t("Choose Excel file")} />
          </div>
          {check?.loading && <p role="status" className="text-sm text-muted">{t("Checking the workbook…")}</p>}
          <Notice tone="info">{t("The workbook is read on the server and discarded. It is not saved, shared or logged.")}</Notice>
          <div><button type="button" onClick={() => setStep(1)} className={OUTLINE}>{t("Back")}</button></div>
        </section>
      )}

      {step === 3 && check && (
        <section className={`${CARD} flex flex-col gap-5`}>
          <h2 className="font-heading text-xl font-bold text-forest">{t("Check and preview")}</h2>
          {check.fileError || check.error ? (
            <p role="alert" className="rounded-2xl border border-[#E8B4AC] bg-[#FDECEA] px-4 py-3 text-sm text-[#7A261B]">
              {check.fileError ? t(FILE_ERRORS[check.fileError], { columns: (check.columns ?? []).join(", ") }) : t(check.error)}
            </p>
          ) : (
            <>
              <p role="status" className="text-[15px] font-semibold text-forest">
                {t("{ready} of {rows} rows are ready to assess; {excluded} rows have problems and will be left out.", check.summary)}
              </p>
              <p className="text-[13px] text-muted">{t("Blank cells are counted as 0 in the calculation, and an entered 0 stays as entered. Both are reported. Rows with problems are never partly assessed.")}</p>
              {check.errors.length > 0 && <ErrorTable errors={check.errors} />}
              {check.preview.length > 0 && (
                <>
                  <h3 className="font-heading text-lg font-bold text-forest">{t("Preview of the first rows")}</h3>
                  <Table head={[t("Line"), t("Household ID"), t("Locality"), t("Entered values")]} rows={check.preview.map((r) => [r.line, r.id, r.locality || "—", enteredText(t, r.inputs)])} />
                </>
              )}
            </>
          )}
          {outcome?.error && <p role="alert" className="text-sm font-semibold text-[#9B2C1F]">{t(outcome.error)}</p>}
          <div className="flex flex-wrap justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              <button type="button" data-back onClick={() => setStep(2)} className={OUTLINE}>{t("Back")}</button>
              <button type="button" onClick={reset} className={OUTLINE}>{t("Replace the file")}</button>
            </div>
            <button type="button" disabled={!check.summary?.ready || outcome?.loading} onClick={calculate} className={SOLID}>
              {outcome?.loading ? t("Calculating…") : t("Confirm and calculate")}
            </button>
          </div>
        </section>
      )}

      {step === 4 && outcome?.data && <Results data={outcome.data} onEdit={() => setStep(1)} onAgain={reset} initialChoice={outcome.choice ?? null} />}
    </PageShell>
  );
}
