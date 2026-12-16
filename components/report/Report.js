"use client";

import { useLanguage, useT } from "@/components/i18n/LanguageProvider";
import { kg, kwpUp, num, UNIT } from "@/components/results/format";
import { limitations, methodRows } from "@/components/results/Methodology";
import { STATUS } from "@/components/results/NetHero";
import { quantityText } from "@/components/results/Totals";
import { FIELDS, FUELS, STEPS } from "@/lib/entries";
import { LANGUAGES } from "@/lib/i18n/translate";

const STRATEGY_LABELS = { treesOnly: "Trees Only", solarOnly: "Solar Only", combined: "Both Combined (Solar + Trees)" };

function Section({ title, children }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 border-b-2 border-primary pb-1 font-heading text-[14pt] font-bold text-forest" style={{ breakAfter: "avoid" }}>{title}</h2>
      {children}
    </section>
  );
}

// head is a list of column titles; rows are lists of cells. Figures align right unless text is set.
function Table({ head, rows, text = false }) {
  const end = text ? "" : "text-right";
  return (
    <table className="w-full border-collapse text-left text-[10pt]">
      {head && (
        <thead>
          <tr className="bg-[#EAF3E3] text-forest">
            {head.map((h, i) => <th key={i} className={`border border-[#C5D6CB] px-2 py-1 ${i ? end : ""}`}>{h}</th>)}
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map((row, r) => (
          <tr key={r} style={{ breakInside: "avoid" }}>
            {row.map((cell, i) => <td key={i} className={`border border-[#C5D6CB] px-2 py-1 tabular-nums ${i ? end : "font-semibold"}`}>{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Plan({ plan, title, t }) {
  return (
    <div className="mt-3">
      <h3 className="mb-1 font-heading text-[11pt] font-bold text-forest">{title}: {kg(plan.target)} {t(UNIT)}</h3>
      <Table head={[t("Species"), t("kg CO₂e / tree / 2 months"), t("Plants"), t("Sequestration (kg CO₂e)")]}
        rows={[
          ...plan.species.map((s) => [
            <span key="n">{t(s.commonName)} <span lang="la" className="font-normal italic">({s.scientificName})</span></span>,
            kg(s.co2PerTreePerTwoMonths), num(s.treesRequired), kg(s.sequestration),
          ]),
          [t("Total"), "", num(plan.totals.trees), kg(plan.totals.sequestration)],
        ]} />
      <p className="mt-1 text-[9pt] text-muted">{t("Surplus beyond the target")}: {kg(plan.totals.surplus)} {t("kg CO₂e")}</p>
    </div>
  );
}

// The household report as it appears in the preview and in the downloaded PDF (the PDF is a capture of this element).
// strategy is the strategy chosen on the results page, if any; location is { city, district, state } when known.
export default function Report({ result, values, autoFilled, plans = {}, name = "", strategy = null, location = null }) {
  const t = useT();
  const { lang } = useLanguage();

  const { status, net, gross, sequestration, progress, recommendations: rec } = result;
  const hasBalance = net !== null;
  const locale = LANGUAGES.find((l) => l.code === lang).locale;
  const date = new Date().toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });

  const typed = (key) => !autoFilled.has(key) && (values[key] ?? "") !== "";
  // Spend and price rows appear only when the user used them.
  const keys = STEPS.flatMap(({ fields }) => fields).flatMap((key) => [key, ...(FUELS[key] ? [FUELS[key].spend].filter(typed) : []), ...(key === "kwh" && typed("kwhSpend") ? ["kwhSpend"] : [])]);
  const entries = keys.map((key) => {
    const { label, unit, default: preset } = FIELDS[key];
    const source = result.sources.find((s) => s.key === key);
    let value;
    if (result.invalidFields.some((f) => f.key === key)) value = t("“{value}” is not valid, not counted", { value: values[key] });
    else if (typed(key)) value = `${values[key]} ${t(unit)}`;
    else if (source?.estimated) value = t("Not entered; estimated as {n} {unit}", { n: num(source.quantity), unit: t(unit) });
    else if (preset) value = t("{value} {unit} (default)", { value: preset, unit: t(unit) });
    else value = t("Not entered (counted as 0)");
    return [t(label), value];
  });

  const solarRows = (solar) => [
    [t("required additional capacity, kWp"), kwpUp(solar.requiredKwp)],
    ...(solar.panels === null ? [] : [
      [t("solar panels required"), num(solar.panels)],
      [t("wattage per panel"), `${num(solar.panelWp)} Wp`],
      [t("installed capacity, kWp"), num(solar.actualKwp)],
    ]),
    [`${t("estimated solar offset")}, ${t(UNIT)}`, kg(solar.offset)],
  ];
  const treeRows = (trees) => [
    [t("trees required"), num(trees.count)],
    [`${t("estimated sequestration")}, ${t(UNIT)}`, kg(trees.sequestration)],
  ];

  return (
    <div id="report-sheet" lang={lang} className="bg-white font-body text-[10pt] leading-snug text-text">
      <header className="flex items-end justify-between gap-4 border-b-4 border-forest pb-2">
        <div>
          <p className="font-heading text-[18pt] font-extrabold text-forest">Carbon Chain</p>
          <h1 className="font-heading text-[13pt] font-bold text-primary">{name ? t("{name}’s Carbon Footprint Report", { name }) : t("Household Carbon Footprint Report")}</h1>
        </div>
        <p className="text-right text-[9pt] text-muted">{t("Date")}: {date}<br />{t("Reporting period: two months")}</p>
      </header>

      {location && (
        <Section title={t("Assessment details")}>
          <Table text rows={[[t("Location"), [location.city, location.district, location.state].filter(Boolean).join(", ")]]} />
        </Section>
      )}

      <Section title={t("Result")}>
        {hasBalance ? (
          <>
            <p className="text-[9pt] text-muted">{t(STATUS[status][0])}</p>
            <p className="font-heading text-[24pt] font-extrabold text-forest">{kg(net)} <span className="text-[11pt] font-bold">{t(UNIT)}</span></p>
            <p className="font-bold text-primary">{t(STATUS[status][1])}{progress !== null && ` · ${Math.floor(progress * 100)}% ${t("toward Net Zero")}`}</p>
          </>
        ) : (
          <p className="font-bold text-forest">{t(status === "none" ? "No usage entered" : "No consumption entered")}</p>
        )}
      </Section>

      <Section title={t("Your entries")}>
        <Table head={[t("Item"), t("Entered value")]} rows={entries} />
      </Section>

      <Section title={t("Emissions by category")}>
        <Table head={[t("Source"), t("Quantity × factor"), t("kg CO₂e")]}
          rows={[
            ...result.sources.map((s) => [t(s.label), s.excluded ? t("Not counted: invalid") : quantityText(s, t), s.excluded ? "—" : kg(s.emissions)]),
            [t("Gross emissions"), "", kg(gross)],
          ]} />
      </Section>

      <Section title={t("Carbon reduction through existing strategies")}>
        <Table rows={[
          [t("Total solar capacity"), `${num(result.solarCapacityKwp)} kWp`],
          [t("Solar offset"), `${kg(sequestration.solar)} ${t("kg CO₂e")}`],
          [t("Tree sequestration"), `${kg(sequestration.trees)} ${t("kg CO₂e")}`],
          [t("Total sequestration"), `${kg(sequestration.total)} ${t("kg CO₂e")}`],
        ]} />
        {hasBalance && <p className="mt-1 text-[9pt] tabular-nums">E_Net = E_Total − S_Total = {kg(gross)} − {kg(sequestration.total)} → {kg(net)} {t("kg CO₂e")}</p>}
      </Section>

      {rec && (
        <Section title={t("Your path to Net Zero")}>
          <p className="mb-2 text-[9pt] text-muted">{t("These are alternatives. Each one on its own covers the remaining debit.")}</p>
          {strategy && <p className="mb-2 font-bold text-primary">{t("Selected strategy")}: {t(STRATEGY_LABELS[strategy])}</p>}
          <h3 className="mb-1 font-heading text-[11pt] font-bold text-forest">{t("Trees Only")}</h3>
          <Table rows={treeRows(rec.treesOnly)} />
          <h3 className="mt-3 mb-1 font-heading text-[11pt] font-bold text-forest">{t("Solar Only")}</h3>
          <Table rows={[...solarRows(rec.solarOnly), [t("surplus beyond the debit, kg CO₂e"), kg(rec.solarOnly.surplus)]]} />
          <h3 className="mt-3 mb-1 font-heading text-[11pt] font-bold text-forest">{t("Both Combined (Solar + Trees)")}</h3>
          <Table rows={[...solarRows(rec.combined.solar), ...treeRows(rec.combined.trees), [t("Combined offset"), `${kg(rec.combined.offset)} ${t("kg CO₂e")}`]]} />
          {plans["trees-only"] && <Plan t={t} plan={plans["trees-only"]} title={`${t("Selected tree species")} — ${t("Trees Only")}`} />}
          {plans["solar-trees"] && <Plan t={t} plan={plans["solar-trees"]} title={`${t("Selected tree species")} — ${t("Both Combined (Solar + Trees)")}`} />}
          {(plans["trees-only"] || plans["solar-trees"]) && (
            <p className="mt-2 text-[9pt] text-muted">{t("Species figures assume established trees. Actual results depend on age, growth, survival, health and climate, and new seedlings do not reach these rates immediately.")}</p>
          )}
        </Section>
      )}

      <Section title={t("Method and limitations")}>
        <Table text rows={methodRows(result.method, t)} />
        <ul className="mt-2 list-disc pl-5 text-[9pt] text-muted">
          {limitations(t).map((line) => <li key={line}>{line}</li>)}
        </ul>
      </Section>
    </div>
  );
}
