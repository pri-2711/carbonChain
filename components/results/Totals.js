"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { kg, num, UNIT } from "./format";

const CARD = "rounded-3xl bg-surface p-5 shadow-soft sm:p-6";

export function Totals({ result, offsetsOnly = false }) {
  const t = useT();
  const { gross, sequestration, solarCapacityKwp } = result;
  const largest = Math.max(gross, sequestration.total, 1e-9);
  const cards = [
    ["Gross emissions", gross, "bg-forest", "E_Total"],
    ["Solar offset", sequestration.solar, "bg-[#D8A92B]", t("Avoided by {n} kWp", { n: num(solarCapacityKwp) })],
    ["Tree sequestration", sequestration.trees, "bg-leaf", "Existing trees"],
    ["Total sequestration", sequestration.total, "bg-primary", "S_Total = solar + trees"],
  ];
  return (
    <div className={`grid gap-4 ${offsetsOnly ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
      {cards.slice(offsetsOnly ? 1 : 0).map(([label, value, colour, hint]) => (
        <div key={label} className={`${CARD} flex flex-col gap-2.5`}>
          <h2 className="text-[13px] font-semibold text-muted">{t(label)}</h2>
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            <strong className="text-3xl text-forest tabular-nums">{kg(value)}</strong>
            <span className="text-xs text-muted">{t(UNIT)}</span>
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-[#EAF0EA]">
            <div className={`h-full rounded-full ${colour}`} style={{ width: `${(value / largest) * 100}%` }} />
          </div>
          <span className="text-xs text-muted">{t(hint)}</span>
        </div>
      ))}
    </div>
  );
}

// "2 cylinders = 28.4 kg × 2.98"
export function quantityText(s, t) {
  const cylinders = s.cylinders === undefined ? "" : `${t(s.cylinders === 1 ? "{n} cylinder" : "{n} cylinders", { n: num(s.cylinders) })} = `;
  const text = `${cylinders}${num(s.quantity)} ${t(s.unit)} × ${num(s.factor)}`;
  // Vehicle fuels say where the quantity came from.
  if (s.estimated === undefined || s.quantity === 0) return text;
  if (s.estimated && s.estimate.price === undefined) return `${text} · ${t("estimated from ₹{spend} spent (approximate)", { spend: num(s.estimate.spend) })}`;
  return `${text} · ${s.estimated ? t("estimated from ₹{spend} spent", { spend: num(s.estimate.spend) }) : t("entered by you")}`;
}

export function Breakdown({ sources }) {
  const t = useT();
  const largest = Math.max(...sources.map((s) => s.emissions), 1e-9);
  return (
    <section className={`${CARD} flex flex-col gap-4`}>
      <h2 className="font-heading text-xl font-bold text-forest">{t("Where your emissions come from")} <span className="text-[13px] font-normal text-muted">({t(UNIT)})</span></h2>
      <ul className="flex flex-col gap-3">
        {sources.map((s) => (
          <li key={s.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3.5 gap-y-1 text-sm sm:grid-cols-[150px_1fr_90px]">
            <span className="flex flex-col">
              <span className="font-semibold">{t(s.label)}</span>
              <span className="text-xs text-muted tabular-nums">{s.excluded ? t("Not counted: invalid") : quantityText(s, t)}</span>
            </span>
            <div className="order-last col-span-2 h-3 overflow-hidden rounded-full bg-[#EAF0EA] sm:order-none sm:col-span-1">
              <div className="h-full rounded-full bg-primary" style={{ width: `${(s.emissions / largest) * 100}%` }} />
            </div>
            <span className="text-right text-muted tabular-nums">{s.excluded ? "—" : kg(s.emissions)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
