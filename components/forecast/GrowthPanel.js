import { Tree } from "@/components/art/shapes";

function Pending() {
  return <span className="rounded-full border border-[#E8CF7A] bg-[#FFF6DB] px-3 py-1 text-xs font-semibold text-[#5C4A0E]">Awaiting verified data</span>;
}

// data is the "data" object from /api/forecast, or null before it arrives.
export default function GrowthPanel({ data }) {
  const ready = data && data.status !== "pending";
  const rows = [
    ["Survival rate", ready ? `${Math.round(data.survivalRate * 1000) / 10}%` : null],
    ["CO₂ sequestration by tree age", ready ? (data.status === "partial" ? `Supplied for ${data.coveredYears} years` : "Supplied") : null],
  ];
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-4">
      <div className="flex flex-col gap-3 rounded-[20px] border-[1.5px] border-[#E1EAE3] bg-[#FBFCFA] p-4.5">
        <h3 className="font-heading text-base font-bold text-forest">Projected tree growth</h3>
        <svg viewBox="0 0 320 100" width="100%" role="img" aria-label="Illustration of a seedling growing into a tree" className="rounded-2xl bg-[#EAF3E3]">
          <path d="M0 82C90 70 220 96 320 78V100H0Z" fill="#B7D79C" />
          <Tree x={50} y={86} scale={0.45} />
          <Tree x={120} y={86} scale={0.75} dark />
          <Tree x={195} y={86} scale={1.1} />
          <Tree x={272} y={86} scale={1.4} dark />
        </svg>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted">Illustration only, not to scale</span>
          {!ready && <Pending />}
        </div>
      </div>
      <div className="flex flex-col gap-3 rounded-[20px] border-[1.5px] border-[#E1EAE3] bg-[#FBFCFA] p-4.5">
        <h3 className="font-heading text-base font-bold text-forest">Growth assumptions</h3>
        <ul className="flex flex-col text-sm">
          {rows.map(([label, value]) => (
            <li key={label} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1EAE3] py-3 last:border-0">
              <span>{label}</span>
              {value ? <strong className="text-forest">{value}</strong> : <Pending />}
            </li>
          ))}
        </ul>
        <p className="text-[13px] leading-relaxed text-muted">
          {ready ? `Source: ${data.reference}. ` : ""}New seedlings are not assumed to absorb as much as established trees.
        </p>
      </div>
    </div>
  );
}
