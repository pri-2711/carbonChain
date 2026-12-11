"use client";

import { useState } from "react";
import { FIELDS, rejectReason } from "@/lib/entries";

export default function NumberField({ name, value, onChange, onTouch, large = false }) {
  const { label, unit, tip, whole } = FIELDS[name];
  const [showTip, setShowTip] = useState(false);
  // Rejected text stays visible, so "-5" is never silently turned into "5".
  const reason = rejectReason(name, value);
  const error = reason && `${reason} This value will not be counted.`;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-3">
        <label htmlFor={name} className="text-sm font-semibold">{label}</label>
        {tip && (
          <button type="button" aria-label={`About ${label}`} aria-expanded={showTip} onClick={() => setShowTip(!showTip)}
            className="-mx-2 -my-3 inline-flex size-11 flex-none cursor-pointer items-center justify-center focus-visible:outline-3 focus-visible:outline-leaf">
            <span className="flex size-5 items-center justify-center rounded-full border-[1.5px] border-primary text-xs font-bold text-primary">i</span>
          </button>
        )}
      </div>
      {showTip && <p className="fade rounded-xl bg-[#EAF3E3] px-3.5 py-2.5 text-[13px] leading-normal text-forest">{tip}</p>}
      <div className="flex items-center overflow-hidden rounded-2xl border-[1.5px] border-[#D5E2D8] bg-surface focus-within:border-primary focus-within:ring-4 focus-within:ring-leaf/30">
        <input id={name} type="text" inputMode={whole ? "numeric" : "decimal"} autoComplete="off"
          placeholder="Optional" value={value} onChange={(e) => onChange(name, e.target.value)}
          // Retyping the same 0 fires no change event, but it is still the user's own entry.
          onBeforeInput={() => onTouch(name)}
          // Select a lone 0 so that typing replaces it.
          onFocus={(e) => value === "0" && e.target.select()}
          onMouseUp={(e) => value === "0" && e.preventDefault()}
          aria-invalid={reason ? true : undefined} aria-describedby={error ? `${name}-error` : undefined}
          className={`w-full min-w-0 flex-1 bg-transparent px-4.5 font-semibold text-forest tabular-nums outline-none placeholder:font-normal placeholder:text-muted/60 ${large ? "h-21 text-[40px]" : "h-14 text-xl"}`} />
        <span className="px-4 text-[13px] font-semibold whitespace-nowrap text-muted">{unit}</span>
      </div>
      {error && <p id={`${name}-error`} role="alert" className="text-[13px] font-semibold text-[#9B2C1F]">{error}</p>}
    </div>
  );
}
