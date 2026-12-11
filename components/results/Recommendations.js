import GroveScene from "@/components/art/GroveScene";
import SolarScene from "@/components/art/SolarScene";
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

function Option({ Scene, tag, title, note, children }) {
  return (
    <article className={`${CARD} flex flex-col overflow-hidden`}>
      <Scene className="aspect-[13/5] h-auto" />
      <div className="flex flex-1 flex-col gap-4 p-6">
        <div>
          <Tag>{tag}</Tag>
          <h3 className="font-heading text-xl font-bold text-forest">{title}</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">{children}</div>
        <p className="mt-auto text-[13px] leading-relaxed text-muted">{note}</p>
      </div>
    </article>
  );
}

function SolarStats({ solar }) {
  const known = solar.panels !== null;
  return (
    <>
      <Stat value={kwpUp(solar.requiredKwp)} label="required additional capacity, kWp" />
      <Stat value={known ? num(solar.panels) : "—"} label={solar.panels === 1 ? "solar panel required" : "solar panels required"} />
      <Stat value={known ? `${num(solar.panelWp)} Wp` : "—"} label="wattage per panel" />
      <Stat value={known ? num(solar.actualKwp) : "—"} label="installed capacity, kWp" />
      <Stat wide value={kg(solar.offset)} label={`estimated solar offset, ${PER}`} />
    </>
  );
}

const solarNote = (solar) => (solar.panels !== null
  ? "Offset is for the whole panels installed. Check roof space and shading with an installer."
  : "Panel count cannot be estimated because no panel wattage was entered. Add the capacity of one panel in step 2. The offset shown is for the required kWp.");

const treeNote = (factor) => `Estimate: assumes each is an established tree absorbing ${num(factor)} kg CO₂e over two months. It does not predict how seedlings grow.`;

function Half({ Scene, title, note, children }) {
  return (
    <div className="flex flex-col gap-4 rounded-[20px] border-[1.5px] border-[#E1EAE3] bg-[#FBFCFA] p-4.5">
      <Scene className="aspect-[13/4] h-auto rounded-2xl" />
      <h4 className="font-heading text-base font-bold text-forest">{title}</h4>
      <div className="grid grid-cols-2 gap-4">{children}</div>
      <p className="mt-auto text-[13px] leading-relaxed text-muted">{note}</p>
    </div>
  );
}

function CombinedCard({ combined, treeFactor }) {
  const { share, solar, trees, offset, surplus } = combined;
  return (
    <article className={`${CARD} flex flex-col gap-4 p-5 sm:p-6`}>
      <div>
        <Tag>Strategy 3 · half and half</Tag>
        <h3 className="font-heading text-xl font-bold text-forest">Solar + Trees (50:50)</h3>
        <p className="text-[13px] text-muted">Each covers {kg(share)} {PER}. Do both parts together.</p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-4">
        <Half Scene={SolarScene} title="50% through solar" note={solarNote(solar)}>
          <SolarStats solar={solar} />
        </Half>
        <Half Scene={GroveScene} title="50% through trees" note={treeNote(treeFactor)}>
          <Stat value={num(trees.count)} label="trees required" />
          <Stat value={kg(trees.sequestration)} label={`estimated sequestration, ${PER}`} />
        </Half>
      </div>
      <p className="flex flex-wrap justify-between gap-2 rounded-2xl bg-[#EAF3E3] px-4 py-3 text-sm text-forest tabular-nums">
        <span>Combined offset: <strong>{kg(offset)} {PER}</strong></span>
        <span>Surplus beyond the debit: <strong>{kg(surplus)} kg CO₂e</strong></span>
      </p>
    </article>
  );
}

export default function Recommendations({ result }) {
  const rec = result.recommendations;
  const { treeFactor } = result.method;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-heading text-2xl font-extrabold text-forest">Your path to Net Zero</h2>
        {rec && <span className="rounded-full border border-[#E8CF7A] bg-[#FFF6DB] px-3 py-1 text-xs font-semibold text-[#5C4A0E]">{rec.status}</span>}
      </div>
      {!rec ? (
        <p className={`${CARD} p-6 text-forest`}>
          There is no remaining debit on these entries, so no extra solar or trees are suggested.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted">
            Choose <strong>one</strong> of three strategies. Each covers the remaining debit of{" "}
            <strong className="text-forest">{kg(result.net)} {PER}</strong>.
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
            <Option Scene={SolarScene} tag="Strategy 1 · 100% solar" title="Solar Only" note={solarNote(rec.solarOnly)}>
              <SolarStats solar={rec.solarOnly} />
            </Option>
            <Option Scene={GroveScene} tag="Strategy 2 · 100% trees" title="Trees Only" note={treeNote(treeFactor)}>
              <Stat value={num(rec.treesOnly.count)} label="trees required in total" />
              <Stat value={kg(rec.treesOnly.sequestration)} label={`estimated sequestration, ${PER}`} />
              <Stat value={kg(rec.treesOnly.debitCovered)} label="carbon debit covered, kg CO₂e" />
              <Stat value={kg(rec.treesOnly.surplus)} label="surplus beyond the debit, kg CO₂e" />
            </Option>
          </div>
          <CombinedCard combined={rec.combined} treeFactor={treeFactor} />
        </>
      )}
    </section>
  );
}
