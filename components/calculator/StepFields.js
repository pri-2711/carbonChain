"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import Icon from "@/components/Icon";
import { derivedKwp, FIELDS, kwpToWp, FUELS, has, LPG_CHOICES, LPG_CYLINDER_KG, showNumber, STEPS } from "@/lib/entries";
import { estimateKwh } from "@/lib/tariff";
import BillUpload from "./BillUpload";
import NumberField from "./NumberField";
import { BillGuide, RooftopArt } from "./StepArt";

const FUEL_ICONS = { lpgCylinders: "cylinder", png: "pipe", wood: "log", petrol: "drop", diesel: "car", cng: "cylinder" };
const ESTIMATE_BUTTON = "min-h-11 cursor-pointer self-start rounded-full border-[1.5px] border-[#C5D6CB] bg-surface px-4 text-[13px] font-semibold text-forest";
// The three vehicle-fuel buttons: dark forest green, white text, two centred lines.
const FUEL_ESTIMATE_BUTTON = "min-h-11 cursor-pointer self-start rounded-full border-[1.5px] border-[#173D32] bg-[#173D32] px-4 py-1.5 text-center text-[13px] leading-tight font-semibold text-white";
const NOTE = "rounded-xl bg-[#EAF3E3] px-3 py-2 text-[13px] font-semibold text-forest";

function TotalCapacity({ values }) {
  const t = useT();
  const total = derivedKwp(values);
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-[#EAF3E3] px-4.5 py-3">
      <span className="text-sm font-semibold text-forest">{t("Total solar capacity (calculated)")}</span>
      <output className="text-2xl font-bold text-forest tabular-nums">{total === null ? "—" : `${showNumber(total)} kWp`}</output>
      <span className="text-[13px] text-muted">
        {total === null ? t("Enter the number of panels and the capacity of one panel.")
          : t("{n} panels × {wp} Wp", { n: values.panels, wp: kwpToWp(values.wp) })}
      </span>
    </div>
  );
}

// LPG is chosen from a list. The weight shown is the number of cylinders times the configured cylinder weight.
function LpgField({ values, onChange }) {
  const t = useT();
  const { label, tip } = FIELDS.lpgCylinders;
  const [showTip, setShowTip] = useState(false);
  const count = has(values, "lpgCylinders") ? Number(values.lpgCylinders) : 0;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-3">
        <label htmlFor="lpgCylinders" className="text-sm font-semibold">{t(label)}</label>
        {tip && (
          <button type="button" aria-label={t("About {label}", { label: t(label) })} aria-expanded={showTip} onClick={() => setShowTip(!showTip)}
            className="-mx-2 -my-3 inline-flex size-11 flex-none cursor-pointer items-center justify-center focus-visible:outline-3 focus-visible:outline-leaf">
            <span className="flex size-5 items-center justify-center rounded-full border-[1.5px] border-primary text-xs font-bold text-primary">i</span>
          </button>
        )}
      </div>
      {showTip && <p className="fade rounded-xl bg-[#EAF3E3] px-3.5 py-2.5 text-[13px] leading-normal text-forest">{t(tip)}</p>}
      <select id="lpgCylinders" value={count > 0 ? String(count) : ""} onChange={(e) => onChange("lpgCylinders", e.target.value)}
        className="h-14 w-full min-w-0 cursor-pointer rounded-2xl border-[1.5px] border-[#D5E2D8] bg-surface px-4 text-lg font-semibold text-forest outline-none focus:border-primary focus:ring-4 focus:ring-leaf/30">
        <option value="">{t("Optional: choose cylinders")}</option>
        {LPG_CHOICES.map((n) => <option key={n} value={n}>{t(n === 1 ? "{n} cylinder" : "{n} cylinders", { n })}</option>)}
      </select>
      {count > 0 && (
        <div role="status" className="flex flex-col gap-0.5 rounded-2xl bg-[#EAF3E3] px-4 py-3">
          <strong className="font-heading text-3xl text-forest tabular-nums">{t("{n} kg LPG", { n: showNumber(count * LPG_CYLINDER_KG) })}</strong>
          <span className="text-[13px] text-muted tabular-nums">{t(count === 1 ? "{count} cylinder × {each} kg per cylinder" : "{count} cylinders × {each} kg per cylinder", { count, each: LPG_CYLINDER_KG })}</span>
        </div>
      )}
    </div>
  );
}

// Electricity from money spent. Units typed by the user, or read from a bill, always win.
function ElectricityEstimate({ values, onChange, onTouch, electricity }) {
  const t = useT();
  const [open, setOpen] = useState(() => Boolean(values.kwhSpend));
  const estimate = electricity.tariff ? estimateKwh(values.kwhSpend, electricity.tariff) : null;
  const spend = <NumberField name="kwhSpend" value={values.kwhSpend ?? ""} onChange={onChange} onTouch={onTouch} />;
  return (
    <div className="flex flex-col gap-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-estimate="kwh" className={ESTIMATE_BUTTON}>{t("Estimate using money spent")}</button>
      {open && (
        <div className="fade flex flex-col gap-3 rounded-2xl bg-[#F3F8EF] p-3.5">
          {!electricity.tariff ? (
            <p role="status" className={NOTE}>{t("Automatic estimation is not available for your area. Please enter the units from your bill.")}</p>
          ) : (
            <>
              {electricity.assumed && <p role="status" className={NOTE}>{t("We could not confirm what kind of place {place} is, so it is treated as a village. If it is a town or city, enter the units from your bill instead.", { place: <span key="p" lang="en">{electricity.place}</span> })}</p>}
              {spend}
              {has(values, "kwh") ? (
                estimate && <p role="status" className={NOTE}>{t("Your units are used, not the estimate of {n} kWh.", { n: Math.round(estimate.kwh) })}</p>
              ) : estimate ? (
                <div role="status" className="flex flex-col gap-0.5 rounded-2xl bg-[#EAF3E3] px-4 py-3">
                  <span className="text-xs font-bold text-primary">{t("Estimated consumption")}</span>
                  <strong className="font-heading text-3xl text-forest tabular-nums">{t("{n} kWh", { n: Math.round(estimate.kwh) })}</strong>
                  <span className="text-[13px] text-muted">{t("This is an approximate estimate, not a meter reading. Enter the units from your bill for an exact figure.")}</span>
                </div>
              ) : values.kwhSpend ? (
                <p role="status" className={NOTE}>{t("Enter an amount above 0 that covers both months.")}</p>
              ) : null}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// One vehicle fuel. Money spent fills the quantity box with an estimate; a quantity the user types always wins.
function FuelCard({ fuel, values, onChange, onTouch, onPreset, prices }) {
  const t = useT();
  const { spend, price } = FUELS[fuel];
  const [open, setOpen] = useState(() => Boolean(values[spend]));
  const reference = prices?.available ? prices.prices[fuel] : null;
  const computed = Number(values[price]) > 0 && has(values, spend) ? Number(values[spend]) / Number(values[price]) : null; // shown only while no quantity is typed
  const estimate = has(values, fuel) ? null : computed;

  // The looked-up price is held for the request but is not an entry until money spent is typed.
  useEffect(() => {
    if (reference && !values[price]) onPreset(price, String(reference));
  }, [reference]); // eslint-disable-line react-hooks/exhaustive-deps

  const typedSpend = (name, text) => {
    onChange(name, text);
    if (text) onTouch(price);
    else if (reference) onPreset(price, String(reference)); // nothing to estimate from, so the price is not an entry
  };

  return (
    <>
      <NumberField name={fuel} value={has(values, fuel) || values[fuel] ? values[fuel] : estimate === null ? "" : showNumber(estimate)}
        estimated={!values[fuel] && estimate !== null} onChange={onChange} onTouch={onTouch} />
      <div className="flex flex-col gap-3">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-estimate={fuel} className={FUEL_ESTIMATE_BUTTON}><span className="block">{t("Estimate using")}</span>{" "}<span className="block">{t("money spent")}</span></button>
        {open && (
          <div className="fade flex flex-col gap-3 rounded-2xl bg-[#F3F8EF] p-3.5">
            {reference ? (
              <NumberField name={spend} value={values[spend] ?? ""} onChange={typedSpend} onTouch={onTouch} />
            ) : (
              <p role="status" className={NOTE}>{t("Automatic estimation is temporarily unavailable. Please enter the quantity.")}</p>
            )}
            {has(values, fuel) && computed !== null && <p role="status" className={NOTE}>{t("Your actual quantity is used, not the estimate.")}</p>}
          </div>
        )}
      </div>
    </>
  );
}

export default function StepFields({ step, values, onChange, onTouch, onPreset, electricity, prices }) {
  const t = useT();
  const { id, title, icon, intro, fields } = STEPS[step - 1];
  const field = (name, large) => <NumberField key={name} name={name} value={values[name] ?? ""} onChange={onChange} onTouch={onTouch} large={large} />;
  const fuel = id === "kitchen" || id === "vehicle";

  return (
    <div className="fade flex flex-col gap-6">
      <div className="flex items-center gap-4.5">
        <span className="flex size-16 flex-none items-center justify-center rounded-[20px] bg-[#EAF3E3]">
          <Icon name={icon} size={32} />
        </span>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold text-primary">{t("Step {n} of 5", { n: step })}</span>
          <h1 className="font-heading text-[28px] leading-tight font-extrabold text-forest">{t(title)}</h1>
          <p className="text-sm leading-normal text-muted">{t(intro)}</p>
        </div>
      </div>

      {id === "solar" && <RooftopArt />}

      {id === "electricity" && (
        <>
          {field("kwh", true)}
          <ElectricityEstimate values={values} onChange={onChange} onTouch={onTouch} electricity={electricity} />
          <BillUpload current={values.kwh ?? ""} onUse={(units) => onChange("kwh", units)} />
          <BillGuide />
        </>
      )}

      {fuel && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5">
          {fields.map((name) => (
            <div key={name} className="flex flex-col gap-3.5 rounded-[20px] border-[1.5px] border-[#E1EAE3] bg-[#FBFCFA] p-4.5">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-[#EAF3E3]">
                <Icon name={FUEL_ICONS[name]} size={26} />
              </span>
              {name === "lpgCylinders" ? <LpgField values={values} onChange={onChange} />
                : FUELS[name] ? <FuelCard fuel={name} values={values} onChange={onChange} onTouch={onTouch} onPreset={onPreset} prices={prices} />
                : field(name)}
            </div>
          ))}
        </div>
      )}

      {(id === "solar" || id === "trees") && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] items-start gap-5">
          {fields.map((name) => field(name))}
        </div>
      )}

      {id === "solar" && <TotalCapacity values={values} />}
    </div>
  );
}
