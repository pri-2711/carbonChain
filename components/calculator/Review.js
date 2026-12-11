import { capacityKwp, FIELDS, has, missingItems, showNumber, STEPS } from "@/lib/entries";

export default function Review({ values, onEdit }) {
  const missing = missingItems(values);
  return (
    <div className="fade flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading text-[28px] font-extrabold text-forest">Review your entries</h1>
        <p className="text-sm text-muted">All usage is for two months. Fields you left blank are counted as 0.</p>
      </div>

      {missing.length > 0 && (
        <div className="rounded-2xl border border-[#E8CF7A] bg-[#FFF6DB] px-4.5 py-3.5 text-[13px] leading-normal text-[#5C4A0E]">
          <strong>Incomplete assessment.</strong> Check these entries: {missing.join(", ")}. Values that are not valid are not counted.
        </div>
      )}

      <ul className="flex flex-col gap-2.5">
        {STEPS.map(({ title, fields }, i) => {
          const parts = fields.filter((k) => (values[k] ?? "") !== "").map((k) => {
            const { short, unit, whole } = FIELDS[k];
            if (!has(values, k)) return `${short}: “${values[k]}” is not valid, so it is not counted`;
            const text = `${short}: ${values[k]}${whole ? "" : ` ${unit}`}`;
            const fromPanels = k === "kwp" && Number(values.kwp) === 0 && capacityKwp(values) > 0;
            return fromPanels ? `${text} (${showNumber(capacityKwp(values))} kWp from your panels is used)` : text;
          });
          return (
            <li key={title} className="flex items-center justify-between gap-3.5 rounded-2xl border-[1.5px] border-[#E1EAE3] py-2.5 pr-2.5 pl-4.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <strong className="text-sm text-forest">{title}</strong>
                <span className="text-[13px] leading-normal text-muted tabular-nums">{parts.join("  ·  ")}</span>
              </div>
              <button type="button" onClick={() => onEdit(i + 1)} aria-label={`Edit ${title}`}
                className="min-h-12 cursor-pointer px-3 text-sm font-semibold text-primary underline">Edit</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
