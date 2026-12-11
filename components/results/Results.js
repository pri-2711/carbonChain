import ForecastSection from "@/components/forecast/ForecastSection";
import Icon from "@/components/Icon";
import Methodology from "./Methodology";
import NetHero from "./NetHero";
import Recommendations from "./Recommendations";
import { Breakdown, Totals } from "./Totals";

const PANEL = "rounded-3xl bg-surface p-6 shadow-soft sm:p-8";
const OUTLINE = "min-h-12 cursor-pointer rounded-full border-[1.5px] border-[#C5D6CB] bg-surface px-7 text-[15px] font-semibold text-forest";
const SOLID = "min-h-12 cursor-pointer rounded-full bg-forest px-7 text-[15px] font-semibold text-white";

export function Loading() {
  return (
    <section role="status" className={`${PANEL} fade flex min-h-[460px] flex-col items-center justify-center gap-6 text-center`}>
      <div className="relative size-35">
        <svg className="animate-spin" width="140" height="140" viewBox="0 0 140 140" aria-hidden="true">
          <circle cx="70" cy="70" r="62" fill="none" stroke="#E4F0DA" strokeWidth="10" />
          <path d="M70 8a62 62 0 0 1 62 62" fill="none" stroke="#286B4B" strokeWidth="10" strokeLinecap="round" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center"><Icon name="leaf" size={48} /></span>
      </div>
      <h1 className="font-heading text-2xl font-bold text-forest">Preparing your carbon balance</h1>
      <p className="text-muted">Adding up emissions and sequestration</p>
    </section>
  );
}

export function ErrorPanel({ message, onRetry, onEdit }) {
  return (
    <section role="alert" className={`${PANEL} fade flex flex-col gap-4`}>
      <h1 className="font-heading text-2xl font-bold text-forest">Nothing was calculated</h1>
      <p className="text-muted">{message}</p>
      <div className="flex flex-wrap justify-between gap-3">
        <button type="button" onClick={onEdit} className={OUTLINE}>Back to review</button>
        <button type="button" onClick={onRetry} className={SOLID}>Try again</button>
      </div>
    </section>
  );
}

export default function Results({ result, onEdit, onRestart }) {
  const { status, invalidFields, blankFieldsCountedAsZero: blank } = result;
  return (
    <div className="fade flex flex-col gap-5">
      {invalidFields.length > 0 && (
        <div role="alert" className="rounded-2xl border border-[#E8CF7A] bg-[#FFF6DB] px-4.5 py-3.5 text-[13px] leading-normal text-[#5C4A0E]">
          <strong>Incomplete assessment.</strong> These entries are not valid and were left out:{" "}
          {invalidFields.map((f) => `${f.label} (“${f.entered}”)`).join(", ")}.
        </div>
      )}

      {status === "none" ? (
        <section className={`${PANEL} flex flex-col items-start gap-3`}>
          <h1 className="font-heading text-3xl font-extrabold text-forest">No usage entered</h1>
          <p className="text-muted">There is nothing to assess yet. Add your electricity or fuel use to see a carbon balance.</p>
        </section>
      ) : status === "no-consumption" ? (
        <>
          <section className={`${PANEL} flex flex-col items-start gap-3`}>
            <h1 className="font-heading text-3xl font-extrabold text-forest">No consumption entered</h1>
            <p className="text-muted">Your offsets are shown below. Add your electricity or fuel use to get a net carbon balance.</p>
          </section>
          <Totals result={result} offsetsOnly />
        </>
      ) : (
        <>
          <NetHero result={result} />
          {blank.length > 0 && <p className="text-[13px] text-muted">{blank.length} blank {blank.length === 1 ? "field was" : "fields were"} counted as 0.</p>}
          <Totals result={result} />
          <Breakdown sources={result.sources} />
          {status !== "zero-reported" && <Recommendations result={result} />}
          {status === "debit" && <ForecastSection debit={result.net} />}
        </>
      )}

      <Methodology result={result} />

      <div className="flex flex-wrap justify-between gap-3">
        <button type="button" onClick={onEdit} className={OUTLINE}>Edit my entries</button>
        <button type="button" onClick={onRestart} className={SOLID}>Start a new calculation</button>
      </div>
    </div>
  );
}
