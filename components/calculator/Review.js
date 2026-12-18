"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { estimateKwh } from "@/lib/tariff";
import { DEFAULT_PANEL_KWP, derivedKwp, kwpToWp, estimatedQuantity, FIELDS, FUELS, has, LPG_CYLINDER_KG, missingItems, showNumber, STEPS } from "@/lib/entries";

export default function Review({ values, onEdit, electricity }) {
  const t = useT();
  const kwhEstimate = !has(values, "kwh") && electricity?.tariff ? estimateKwh(values.kwhSpend, electricity.tariff) : null;
  const missing = missingItems(values, kwhEstimate !== null);
  return (
    <div className="fade flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading text-[28px] font-extrabold text-forest">{t("Review your entries")}</h1>
        <p className="text-sm text-muted">{t("All usage is for two months. Fields you left blank are counted as 0.")} {t("A blank panel capacity is taken as {wp} Wp.", { wp: kwpToWp(DEFAULT_PANEL_KWP) })}</p>
      </div>

      {missing.length > 0 && (
        <div className="rounded-2xl border border-[#E8CF7A] bg-[#FFF6DB] px-4.5 py-3.5 text-[13px] leading-normal text-[#5C4A0E]">
          <strong>{t("Incomplete assessment.")}</strong> {t("Check these entries: {list}. Values that are not valid are not counted.", { list: missing.map((m) => t(m)).join(", ") })}
        </div>
      )}

      <ul className="flex flex-col gap-2.5">
        {STEPS.map(({ title, fields }, i) => {
          const parts = fields.filter((k) => (values[k] ?? "") !== "").map((k) => {
            const { short, unit, whole } = FIELDS[k];
            if (!has(values, k)) return t("{label}: “{value}” is not valid, so it is not counted", { label: t(short), value: values[k] });
            const text = `${t(short)}: ${values[k]}${whole ? "" : ` ${t(unit)}`}`;
            return k === "lpgCylinders" ? `${text} (${showNumber(Number(values[k]) * LPG_CYLINDER_KG)} ${t("kg")})` : text;
          });
          // Fuels: say whether the quantity was typed or estimated from money spent.
          fields.filter((k) => FUELS[k]).forEach((k) => {
            const estimate = estimatedQuantity(values, k);
            if (estimate === null) return;
            const unit = t(FIELDS[k].unit);
            parts.push(has(values, k) ? `${t(FIELDS[k].short)}: ${t("entered by you, so the estimate is not used")}`
              : `${t(FIELDS[k].short)}: ${t("Estimated: {n} {unit} (₹{spend} ÷ ₹{price})", { n: showNumber(estimate), unit, spend: values[FUELS[k].spend], price: values[FUELS[k].price] })}`);
          });
          if (fields.includes("kwh") && kwhEstimate) parts.push(`${t("Consumption")}: ${t("Estimated: {n} kWh", { n: Math.round(kwhEstimate.kwh) })}`);
          if (fields.includes("wp") && derivedKwp(values) !== null) parts.push(`${t("Total capacity")}: ${showNumber(derivedKwp(values))} kWp`);
          return (
            <li key={title} className="flex items-center justify-between gap-3.5 rounded-2xl border-[1.5px] border-[#E1EAE3] py-2.5 pr-2.5 pl-4.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <strong className="text-sm text-forest">{t(title)}</strong>
                <span className="text-[13px] leading-normal text-muted tabular-nums">{parts.join("  ·  ")}</span>
              </div>
              <button type="button" onClick={() => onEdit(i + 1)} aria-label={`${t("Edit")}: ${t(title)}`}
                className="min-h-12 cursor-pointer px-3 text-sm font-semibold text-primary underline">{t("Edit")}</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
