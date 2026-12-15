"use client";

import { useRef, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { rejectReason, showNumber } from "@/lib/entries";

export const BILL_WARNINGS = {
  units_not_found: "No units (kWh) were found. Type them from your bill.",
  units_ambiguous: "More than one units figure was found. Check the bill and type the right one.",
  units_unlabelled: "The units figure had no clear label. Please check it against your bill.",
  period_not_found: "The billing period was not found. Make sure you enter two months of units.",
  one_month_bill: "This bill covers about one month. The app needs two months, so add your other bill too.",
  long_period: "This bill covers more than two months. Enter only two months of units.",
  low_confidence: "The photo was hard to read. Check every value carefully.",
};

const BOX = "w-full min-w-0 rounded-xl border-[1.5px] border-[#D5E2D8] bg-surface px-3 py-2 text-base font-semibold text-forest outline-none focus:border-primary focus:ring-4 focus:ring-leaf/30";
const PILL = "min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold";

// Upload a bill, review what was read, then choose to use the units. Nothing is filled in until then.
export default function BillUpload({ current, onUse }) {
  const t = useT();
  const input = useRef(null);
  const [state, setState] = useState({}); // { busy } | { error } | { bill, draft } | { used }

  async function read(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setState({ busy: true });
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/bill", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) return setState({ error: body.error });
      const { unitsKwh, period, amountPayable, tariff } = body.fields;
      setState({
        bill: body,
        draft: {
          units: unitsKwh ? showNumber(unitsKwh.value) : "",
          start: period?.start ?? "",
          end: period?.end ?? "",
          amount: amountPayable ? showNumber(amountPayable.value) : "",
          tariff: tariff?.value ?? "",
        },
      });
    } catch {
      setState({ error: "The bill could not be read. Check your connection, or type the units yourself." });
    }
  }

  const { bill, draft } = state;
  const edit = (key, value) => setState({ bill, draft: { ...draft, [key]: value } });
  const unitsOk = draft && draft.units !== "" && rejectReason("kwh", draft.units) === null && Number.isFinite(Number(draft.units));
  const existing = current !== "" && rejectReason("kwh", current) === null ? Number(current) : 0;

  const use = (value) => {
    onUse(value);
    setState({ used: value });
  };

  const field = (key, label, line, type = "text") => (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[13px] font-semibold">{t(label)}</span>
      <input type={type} inputMode={key === "units" || key === "amount" ? "decimal" : undefined} value={draft[key]} onChange={(e) => edit(key, e.target.value)} className={BOX} />
      <span className="text-[11px] break-words text-muted">{line ? <>{t("Read from")}: <span lang="en">“{line}”</span></> : t("Not found on the bill")}</span>
    </label>
  );

  return (
    <section aria-label={t("Upload electricity bill")} className="flex flex-col gap-3 rounded-[18px] border-[1.5px] border-dashed border-primary bg-[#FBFCFA] p-4.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <strong className="text-sm text-forest">{t("Upload electricity bill")}</strong>
          <span className="text-[13px] text-muted">{t("Photo or PDF, up to 5 MB. It is read once and not saved.")}</span>
        </div>
        <button type="button" onClick={() => input.current.click()} disabled={state.busy} className={`${PILL} bg-forest text-white disabled:opacity-50`}>
          {state.busy ? t("Reading the bill…") : t("Choose file")}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={read} className="hidden" data-bill-input />
      </div>

      {state.error && <p role="alert" className="rounded-xl bg-[#FFF6DB] px-3.5 py-2.5 text-[13px] text-[#5C4A0E]">{t(state.error)}</p>}
      {state.used !== undefined && <p role="status" className="text-[13px] font-semibold text-primary">{t("Added to electricity consumption: {n} kWh", { n: state.used })}</p>}

      {bill && (
        <div className="fade flex flex-col gap-3" data-bill-review>
          <p className="text-[13px] font-semibold text-forest">{t("Check these values before using them.")}</p>
          {bill.warnings.length > 0 && (
            <ul className="list-disc rounded-xl bg-[#FFF6DB] py-2.5 pr-3.5 pl-8 text-[13px] text-[#5C4A0E]">
              {bill.warnings.map((w) => <li key={w}>{t(BILL_WARNINGS[w])}</li>)}
            </ul>
          )}
          {bill.unitCandidates.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {bill.unitCandidates.map((c, i) => (
                <button key={i} type="button" onClick={() => edit("units", showNumber(c.value))} className={`${PILL} border-[1.5px] border-[#C5D6CB] text-forest`}>{showNumber(c.value)} kWh</button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
            {field("units", "Units consumed (kWh)", bill.fields.unitsKwh?.line)}
            {field("start", "Billing period from", bill.fields.period?.line, "date")}
            {field("end", "Billing period to", bill.fields.period?.line, "date")}
            {field("amount", "Amount payable (₹)", bill.fields.amountPayable?.line)}
            {field("tariff", "Tariff category", bill.fields.tariff?.line)}
          </div>
          <p className="text-[12px] text-muted">{t("Only the units are used in the calculation. The amount is never converted into units.")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!unitsOk} onClick={() => use(draft.units)} className={`${PILL} bg-forest text-white disabled:opacity-50`}>{t("Use these units")}</button>
            {existing > 0 && unitsOk && (
              <button type="button" onClick={() => use(showNumber(existing + Number(draft.units)))} className={`${PILL} border-[1.5px] border-primary text-primary`}>
                {t("Add to {n} kWh already entered", { n: current })}
              </button>
            )}
            <button type="button" onClick={() => setState({})} className={`${PILL} text-muted underline`}>{t("Discard")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
