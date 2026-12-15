"use client";

import Link from "next/link";
import { useLanguage, useT } from "@/components/i18n/LanguageProvider";
import Logo from "@/components/Logo";
import { LANGUAGES } from "@/lib/i18n/translate";
import { periodLabel, recentPeriods } from "@/lib/period";

export const CARD = "rounded-3xl bg-surface p-5 shadow-soft sm:p-6";
export const INPUT = "w-full min-w-0 rounded-xl border-[1.5px] border-[#D5E2D8] bg-surface px-3 py-2.5 text-[15px] text-forest outline-none focus:border-primary focus:ring-4 focus:ring-leaf/30";
export const SOLID = "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-forest px-7 text-[15px] font-semibold text-white transition hover:-translate-y-0.5 hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0";
export const OUTLINE = "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[#C5D6CB] bg-surface px-7 text-[15px] font-semibold text-forest";
export const CATEGORY_LABELS = { kwh: "Electricity", png: "PNG", lpg: "LPG", wood: "Firewood", petrol: "Petrol", diesel: "Diesel", cng: "CNG" };

export const useLocale = () => LANGUAGES.find((l) => l.code === useLanguage().lang).locale;

// A page with the logo, a Back to Home link and a title. The language selector is fixed in the layout.
export function PageShell({ title, intro, children, width = "max-w-[1100px]", action }) {
  const t = useT();
  return (
    <div className="min-h-dvh bg-[#EEF4EA] px-4 pt-16 pb-12 sm:px-6">
      <div className={`mx-auto flex ${width} flex-col gap-6`}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/home" aria-label={t("Carbon Chain home")}><Logo /></Link>
          {action ?? <Link href="/home" className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Home")}</Link>}
        </header>
        <main className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="font-heading text-[clamp(28px,4vw,40px)] leading-tight font-extrabold text-forest">{title}</h1>
            {intro && <p className="max-w-[720px] text-[15px] leading-relaxed text-muted">{intro}</p>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

export function Notice({ children, tone = "warn" }) {
  const colours = tone === "warn" ? "border-[#E8CF7A] bg-[#FFF6DB] text-[#5C4A0E]" : "border-leaf bg-[#EAF3E3] text-forest";
  return <p role="status" className={`rounded-2xl border px-4 py-3 text-sm leading-normal ${colours}`}>{children}</p>;
}

export function Field({ label, hint, children }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-semibold text-text">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function PeriodSelect({ value, onChange }) {
  const t = useT();
  const locale = useLocale();
  return (
    <Field label={t("Assessment period (two months)")}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
        {recentPeriods().map((p) => <option key={p} value={p}>{periodLabel(p, locale)}</option>)}
      </select>
    </Field>
  );
}

export function Table({ head, rows, caption }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="bg-[#EAF3E3] text-forest">{head.map((h, i) => <th key={i} scope="col" className="px-2.5 py-2 whitespace-nowrap">{h}</th>)}</tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((row, r) => (
            <tr key={r} className="border-b border-[#E1EAE3]">{row.map((c, i) => <td key={i} className="px-2.5 py-2">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Stat({ label, value, hint }) {
  return (
    <div className={`${CARD} flex flex-col gap-1 p-4 sm:p-5`}>
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      <strong className="text-2xl text-forest tabular-nums">{value}</strong>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}
