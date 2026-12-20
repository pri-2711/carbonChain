"use client";

import { useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import Link from "next/link";
import GroveScene from "@/components/art/GroveScene";
import SolarScene from "@/components/art/SolarScene";
import StrategyTabs from "./StrategyTabs";
import AlternativeFlow from "./AlternativeFlow";
import SpeciesPicker from "./SpeciesPicker";
import { kg, kwpUp, num } from "./format";

const CARD = "rounded-3xl bg-surface shadow-soft";
const PER = "kg CO₂e / 2 months";

function Tag({ children }) {
  return <span className="text-xs font-bold text-primary">{children}</span>;
}

function Stat({ value, label, wide = false }) {
  return (
    <p className={`flex flex-col gap-1 ${wide ? "col-span-2 rounded-2xl bg-[#EAF3E3] px-4 py-3" : ""}`}>
      <strong className="text-3xl text-forest tabular-nums">{value}</strong>
      <span className="text-xs text-muted">{label}</span>
    </p>
  );
}

function Option({ Scene, tag, title, note, footer, children }) {
  return (
    <article className={`${CARD} flex flex-col overflow-hidden`}>
      <Scene className="aspect-[13/5] h-auto" />
      <div className="flex flex-1 flex-col gap-4 p-6">
        <div>
          <Tag>{tag}</Tag>
          <h3 className="font-heading text-xl font-bold text-forest">{title}</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">{children}</div>
        {footer}
        {note && <p className="mt-auto text-[13px] leading-relaxed text-muted">{note}</p>}
      </div>
    </article>
  );
}

function SolarStats({ solar }) {
  const t = useT();
  const known = solar.panels !== null;
  return (
    <>
      <Stat value={kwpUp(solar.requiredKwp)} label={t("required additional capacity, kWp")} />
      <Stat value={known ? num(solar.panels) : "—"} label={t(solar.panels === 1 ? "solar panel required" : "solar panels required")} />
      <Stat value={known ? `${num(solar.panelWp)} Wp` : "—"} label={t("wattage per panel")} />
      <Stat value={known ? num(solar.actualKwp) : "—"} label={t("installed capacity, kWp")} />
      <Stat wide value={kg(solar.offset)} label={`${t("estimated solar offset")}, ${t(PER)}`} />
    </>
  );
}

const solarNote = (solar) => (solar.panels !== null
  ? "Offset is for the whole panels installed. Check roof space and shading with an installer."
  : "Panel count cannot be estimated because no panel wattage was entered. Add the capacity of one panel in step 2. The offset shown is for the required kWp.");

function Half({ Scene, title, note, footer, children }) {
  return (
    <div className="flex flex-col gap-4 rounded-[20px] border-[1.5px] border-[#E1EAE3] bg-[#FBFCFA] p-4.5">
      <Scene className="aspect-[13/4] h-auto rounded-2xl" />
      <h4 className="font-heading text-base font-bold text-forest">{title}</h4>
      <div className="grid grid-cols-2 gap-4">{children}</div>
      {footer}
      {note && <p className="mt-auto text-[13px] leading-relaxed text-muted">{note}</p>}
    </div>
  );
}

// Opens the plant-with-an-organisation page with the established-tree requirement already worked out by the strategy.
function PlantWith({ count, strategy }) {
  const t = useT();
  return <Link href={`/plant-trees?trees=${count}&strategy=${strategy}&returnTo=%2Fcalculator%3Fresults%3D1`} data-plant-with className="inline-flex min-h-11 items-center justify-center self-start rounded-full border-[1.5px] border-primary bg-surface px-5 text-sm font-semibold text-primary">{t("Plant with an organisation")}</Link>;
}

function CombinedCard({ combined, debit, onPlan, remaining, picker }) {
  const t = useT();
  const { share, solar, trees, offset, surplus } = combined;
  return (
    <article className={`${CARD} flex flex-col gap-4 p-5 sm:p-6`}>
      <div>
        <Tag>{t("Half and half")}</Tag>
        <h3 className="font-heading text-xl font-bold text-forest">{t("Both Combined (Solar + Trees)")}</h3>
        <p className="text-[13px] text-muted">{t("Each covers {value}. Do both parts together.", { value: `${kg(share)} ${t(PER)}` })}</p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-4">
        <Half Scene={SolarScene} title={t("50% through solar")} note={t(solarNote(solar))}>
          <SolarStats solar={solar} />
        </Half>
        <Half Scene={GroveScene} title={t("50% through trees")} footer={<><SpeciesPicker strategy="solar-trees" debit={debit} onPlan={onPlan} {...picker("solar-trees")} /><PlantWith count={trees.count} strategy="combined" /></>}>
          <Stat value={num(trees.count)} label={t("trees required")} />
          <Stat value={kg(trees.sequestration)} label={`${t("estimated sequestration")}, ${t(PER)}`} />
        </Half>
      </div>
      <p className="flex flex-wrap justify-between gap-2 rounded-2xl bg-[#EAF3E3] px-4 py-3 text-sm text-forest tabular-nums">
        <span>{t("Combined offset")}: <strong>{kg(offset)} {t(PER)}</strong></span>
        <span>{t("Surplus beyond the debit")}: <strong>{kg(surplus)} {t("kg CO₂e")}</strong></span>
        <span>{t("Remaining debit after this strategy")}: <strong>{remaining}</strong></span>
      </p>
    </article>
  );
}


// Three choices; only the chosen strategy's card is shown. All three stay mounted so each keeps its species selection.
// choice / onChoice and chosen / onChosen are held by the results page, so they survive a visit to the report preview.
export default function Recommendations({ result, onPlan, choice = null, onChoice = () => {}, chosen = {}, onChosen }) {
  const t = useT();
  const rec = result.recommendations;
  const [alt, setAlt] = useState(null); // the educational alternative whose flowchart is open; the strategy choice itself is untouched
  const shown = alt ? null : choice;
  const picker = (strategy) => ({ initialChosen: chosen[strategy], onChosen });
  const remaining = (offset) => `${kg(Math.max(result.net - offset, 0))} ${t(PER)}`;
  const Remaining = ({ offset }) => <p className="text-[13px] text-muted">{t("Remaining debit after this strategy")}: <strong className="text-forest">{remaining(offset)}</strong></p>;

  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-heading text-2xl font-extrabold text-forest">{t("Your path to Net Zero")}</h2>
      {!rec ? (
        <p className={`${CARD} p-6 text-forest`}>
          {t("There is no remaining debit on these entries, so no further action is suggested.")}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {t("Choose a strategy to cover the remaining debit of {value}.", { value: <strong key="v" className="text-forest">{kg(result.net)} {t(PER)}</strong> })}
          </p>
          <StrategyTabs choice={shown} onChoose={(k) => { setAlt(null); onChoice(k); }} ids alt={alt} onAlt={setAlt} />
          {alt && <AlternativeFlow kind={alt} onClose={() => setAlt(null)} />}

          <div role="tabpanel" id="panel-treesOnly" aria-labelledby="tab-treesOnly" hidden={shown !== "treesOnly"}>
            <Option Scene={GroveScene} tag={t("100% trees")} title={t("Trees Only")}
              footer={<><SpeciesPicker strategy="trees-only" debit={result.net} onPlan={onPlan} {...picker("trees-only")} /><PlantWith count={rec.treesOnly.count} strategy="treesOnly" /><Remaining offset={rec.treesOnly.sequestration} /></>}>
              <Stat value={num(rec.treesOnly.count)} label={t("trees required in total")} />
              <Stat value={kg(rec.treesOnly.sequestration)} label={`${t("estimated sequestration")}, ${t(PER)}`} />
              <Stat value={kg(rec.treesOnly.debitCovered)} label={t("carbon debit covered, kg CO₂e")} />
              <Stat value={kg(rec.treesOnly.surplus)} label={t("surplus beyond the debit, kg CO₂e")} />
            </Option>
          </div>
          <div role="tabpanel" id="panel-solarOnly" aria-labelledby="tab-solarOnly" hidden={shown !== "solarOnly"}>
            <Option Scene={SolarScene} tag={t("100% solar")} title={t("Solar Only")} note={t(solarNote(rec.solarOnly))} footer={<Remaining offset={rec.solarOnly.offset} />}>
              <SolarStats solar={rec.solarOnly} />
              <Stat value={kg(rec.solarOnly.surplus)} label={t("surplus beyond the debit, kg CO₂e")} />
            </Option>
          </div>
          <div role="tabpanel" id="panel-combined" aria-labelledby="tab-combined" hidden={shown !== "combined"}>
            <CombinedCard combined={rec.combined} debit={result.net} onPlan={onPlan} picker={picker} remaining={remaining(rec.combined.offset)} />
          </div>

          <Link href="/plantation" data-plantation
            className="group flex items-center justify-between gap-4 rounded-3xl bg-forest px-6 py-5 text-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift">
            <span className="font-heading text-lg font-bold sm:text-xl">{t("Connect with Plantation Organisations & Nurseries")}</span>
            <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-leaf text-2xl text-[#10291F] transition group-hover:translate-x-1">→</span>
          </Link>
        </>
      )}
    </section>
  );
}
