"use client";

import { useLanguage, useT } from "@/components/i18n/LanguageProvider";
import { kg, kwpUp, num } from "@/components/results/format";
import { periodLabel } from "@/lib/period";
import { ROW_ERRORS } from "./messages";
import { CATEGORY_LABELS, useLocale } from "./ui";
import ModelResults from "./ModelResults";

function Block({ title, head, rows, children }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 border-b-2 border-primary pb-1 font-heading text-[14pt] font-bold text-forest" style={{ breakAfter: "avoid" }}>{title}</h2>
      {rows && (
        <table className="w-full border-collapse text-left text-[10pt]">
          {head && <thead><tr className="bg-[#EAF3E3] text-forest">{head.map((h, i) => <th key={i} className={`border border-[#C5D6CB] px-2 py-1 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>}
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} style={{ breakInside: "avoid" }}>{row.map((c, i) => <td key={i} className={`border border-[#C5D6CB] px-2 py-1 tabular-nums ${i ? "text-right" : "font-semibold"}`}>{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
      {children}
    </section>
  );
}

// The printable village or city report. It holds totals and counts only: no household IDs, names or per-household rows.
export default function CommunityReport({ data, strategy = null }) {
  const t = useT();
  const { lang } = useLanguage();
  const locale = useLocale();

  const { details, totals, averages, incomplete, strategies, method } = data;
  const unit = t("kg CO₂e");
  const PER = t("kg CO₂e / 2 months");
  const city = details.kind === "city";
  const date = new Date().toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
  const problems = Object.entries(data.errors.reduce((acc, e) => ({ ...acc, [e.code]: (acc[e.code] ?? 0) + 1 }), {}));
  const solarRows = (s) => [[t("required additional capacity, kWp"), kwpUp(s.requiredKwp)], [t("solar panels required"), `${num(s.panels)} (${strategies.panelWp} Wp)`], [`${t("estimated solar offset")}, ${PER}`, kg(s.offset)]];

  return (
    <div id="report-sheet" lang={lang} className="bg-white font-body text-[10pt] leading-snug text-text">
      <header className="flex items-end justify-between gap-4 border-b-4 border-forest pb-2">
        <div>
          <p className="font-heading text-[18pt] font-extrabold text-forest">Carbon Chain</p>
          <h1 className="font-heading text-[13pt] font-bold text-primary">{t(city ? "City Carbon Footprint Report" : "Village Carbon Footprint Report")}</h1>
        </div>
        <p className="text-right text-[9pt] text-muted">{t("Date")}: {date}<br />{t("Reporting period: two months")}</p>
      </header>

      <Block title={t("Assessment details")} rows={[
        [t(city ? "City name" : "Village name"), details.name],
        [t("District"), details.district],
        [t("State"), details.state],
        [t("Assessment period (two months)"), periodLabel(details.period, locale)],
        [t("Total households assessed"), num(data.households)],
      ]} />

      <Block title={t("Result")} rows={[
        [t("Status"), t(totals.netZero ? "Net Zero reached for this period" : "Not yet Net Zero")],
        [t("Total gross emissions"), `${kg(totals.gross)} ${unit}`],
        [t("Total solar offset"), `${kg(totals.solar)} ${unit}`],
        [t("Total existing-tree sequestration"), `${kg(totals.trees)} ${unit}`],
        [t("Total reduction"), `${kg(totals.sequestration)} ${unit}`],
        [t("Total net carbon debit"), `${kg(totals.net)} ${unit}`],
        [t("Average gross emissions per household"), `${kg(averages.gross)} ${unit}`],
        [t("Average net debit per household"), `${kg(averages.net)} ${unit}`],
        [t("Households still in debit"), num(data.distribution.inDebit)],
        [t("Households at Net Zero or better"), num(data.distribution.netZeroOrBetter)],
        [t("Households with solar"), `${totals.solarHouseholds} (${Number(totals.solarKwp.toFixed(3))} kWp)`],
        [t("Households with trees"), `${totals.treeHouseholds} (${t("{n} trees", { n: num(totals.treeCount) })})`],
      ]} />

      <Block title={t("Emissions by category")} head={[t("Source"), unit]} rows={Object.entries(totals.categories).map(([k, v]) => [t(CATEGORY_LABELS[k]), kg(v)])} />

      {data.model && <section className="mt-5" style={{ breakBefore: "page" }}><ModelResults model={data.model} pointsHidden={data.model.pointsHidden} /></section>}

      {data.localities.length > 1 || data.localities[0]?.name ? (
        <Block title={t("Comparison between localities")} head={[t("Locality"), t("Households"), t("Total emissions"), t("Total reduction"), t("Remaining emissions")]}
          rows={data.localities.map((l) => [l.name || t("Not specified"), l.households, kg(l.gross), kg(l.sequestration), kg(l.net)])} />
      ) : null}

      <Block title={t("Your path to Net Zero")}>
        {strategies ? (
          <>
            <p className="mb-2 text-[9pt] text-muted">{t("These are alternatives. Each one on its own covers the remaining debit.")} {t("Panel counts use the default rating of {wp} Wp.", { wp: strategies.panelWp })}</p>
            {strategy && <p className="mb-2 font-bold text-primary">{t("Selected strategy")}: {t({ treesOnly: "Trees Only", solarOnly: "Solar Only", combined: "Both Combined (Solar + Trees)" }[strategy])}</p>}
            <h3 className="mb-1 font-heading text-[11pt] font-bold text-forest">{t("Trees Only")}</h3>
            <table className="w-full border-collapse text-[10pt]"><tbody>
              {[[t("trees required in total"), num(strategies.treesOnly.count)], [`${t("estimated sequestration")}, ${PER}`, kg(strategies.treesOnly.sequestration)], [t("surplus beyond the debit, kg CO₂e"), kg(strategies.treesOnly.surplus)]].map(([a, b]) => (
                <tr key={a}><td className="border border-[#C5D6CB] px-2 py-1 font-semibold">{a}</td><td className="border border-[#C5D6CB] px-2 py-1 text-right tabular-nums">{b}</td></tr>))}
            </tbody></table>
            <h3 className="mt-3 mb-1 font-heading text-[11pt] font-bold text-forest">{t("Solar Only")}</h3>
            <table className="w-full border-collapse text-[10pt]"><tbody>
              {[...solarRows(strategies.solarOnly), [t("surplus beyond the debit, kg CO₂e"), kg(strategies.solarOnly.surplus)]].map(([a, b]) => (
                <tr key={a}><td className="border border-[#C5D6CB] px-2 py-1 font-semibold">{a}</td><td className="border border-[#C5D6CB] px-2 py-1 text-right tabular-nums">{b}</td></tr>))}
            </tbody></table>
            <h3 className="mt-3 mb-1 font-heading text-[11pt] font-bold text-forest">{t("Both Combined (Solar + Trees)")}</h3>
            <table className="w-full border-collapse text-[10pt]"><tbody>
              {[...solarRows(strategies.combined.solar), [t("trees required"), num(strategies.combined.trees.count)], [`${t("Combined offset")}, ${PER}`, kg(strategies.combined.offset)], [t("surplus beyond the debit, kg CO₂e"), kg(strategies.combined.surplus)]].map(([a, b]) => (
                <tr key={a}><td className="border border-[#C5D6CB] px-2 py-1 font-semibold">{a}</td><td className="border border-[#C5D6CB] px-2 py-1 text-right tabular-nums">{b}</td></tr>))}
            </tbody></table>
          </>
        ) : <p>{t("There is no remaining debit on these entries, so no further action is suggested.")}</p>}
      </Block>

      <Block title={t("Validation summary and data limitations")}>
        <ul className="list-disc pl-5 text-[9.5pt]">
          <li>{t("{ready} of {rows} rows are ready to assess; {excluded} rows have problems and will be left out.", { ready: data.summary.ready, rows: data.summary.rows, excluded: data.summary.excluded })}</li>
          {problems.map(([code, n]) => <li key={code}>{t(ROW_ERRORS[code], { first: "—" })}: {n}</li>)}
          <li>{t("{a} of {b} households left at least one source blank; {c} blank entries were counted as 0. {d} rows were left out because of errors.", { a: incomplete.householdsWithBlanks, b: data.households, c: incomplete.blankEntriesCountedAsZero, d: data.excludedRows })}</li>
          <li>{t("Every household was calculated on its own, then the results were added up. A surplus in one household offsets debit in another in the community total.")}</li>
          <li>{t("Material usage is not included because no material quantities or emission factors were supplied.")}</li>
          <li>{t("Based only on the data supplied. Not a verified or certified carbon footprint.")}</li>
        </ul>
        {method && <p className="mt-2 text-[9pt] text-muted tabular-nums">{t("Method: grid {grid} kg CO₂e/kWh; solar {yield} kWh per kWp per month; trees {tree} kg CO₂e per tree per two months.", { grid: method.gridFactor, yield: method.solarYield, tree: method.treeFactor })}</p>}
      </Block>
    </div>
  );
}
