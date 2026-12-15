"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { num } from "./format";

// Also used by the PDF report.
export function methodRows(method, t) {
  const { solarPerKwp, solarYield, gridFactor, periodMonths, treeFactor, lpgCylinderKg } = method;
  return [
    [t("Gross emissions"), t("Sum of quantity × emission factor for the seven sources")],
    [t("Solar capacity"), t("Number of panels × capacity of one panel (Wp) ÷ 1000 = kWp")],
    [t("LPG"), t("Cylinders × {kg} kg", { kg: num(lpgCylinderKg) })],
    [t("Panel capacity"), t("A blank panel capacity is taken as {wp} Wp.", { wp: num(method.defaultPanelWp) })],
    [t("Vehicle fuel"), t("The actual quantity is used when entered. Otherwise it is estimated from the money spent.")],
    [t("Electricity"), t("Units from your bill, or typed by you, are used. Otherwise they are estimated from the money spent.")],
    [t("Solar offset"), t("kWp × {yield} kWh per month × {grid} × {months} months = kWp × {total}", { yield: num(solarYield), grid: num(gridFactor), months: num(periodMonths), total: num(solarPerKwp) })],
    [t("Trees"), t("Tree count × {factor} kg CO₂e per 2 months, for every species and size", { factor: num(treeFactor) })],
    [t("Net balance"), "E_Net = E_Total − S_Total"],
    [t("Units"), t("kg CO₂e over a two-month period")],
  ];
}

export function limitations(t) {
  return [
    t("Material usage is not included, because no material quantities or emission factors were supplied."),
    t("Fields left blank are counted as 0."),
    t("An electricity figure estimated from money spent is approximate, not a meter reading."),
    t("Based only on your own entries. This is not a verified or certified carbon footprint."),
  ];
}

export default function Methodology({ result }) {
  const t = useT();
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-surface p-6 text-[13px] leading-relaxed shadow-soft">
      <h2 className="font-heading text-xl font-bold text-forest">{t("Method and limitations")}</h2>
      <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[140px_1fr]">
        {methodRows(result.method, t).map(([term, text]) => (
          <div key={term} className="contents">
            <dt className="font-semibold text-forest">{term}</dt>
            <dd className="text-muted">{text}</dd>
          </div>
        ))}
      </dl>
      <ul className="list-disc pl-5 text-muted">
        {limitations(t).map((line) => <li key={line}>{line}</li>)}
      </ul>
    </section>
  );
}
