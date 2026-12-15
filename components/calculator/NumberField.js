"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { useState } from "react";
import { FIELDS, rejectReason } from "@/lib/entries";

export default function NumberField({ name, value, onChange, onTouch, large = false, estimated = false }) {
  const t = useT();
  const { label, unit, tip, whole, helper, default: preset } = FIELDS[name];
  const [showTip, setShowTip] = useState(false);
  // Rejected text stays visible, so "-5" is never silently turned into "5".
  const reason = rejectReason(name, value);
  const error = reason && `${t(reason)} ${t("This value will not be counted.")}`;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-3">
        <label htmlFor={name} className="text-sm font-semibold">{t(label)}</label>
        {estimated && <span className="rounded-full bg-[#EAF3E3] px-2.5 py-0.5 text-xs font-bold text-primary">{t("Estimated")}</span>}
        {tip && (
          <button type="button" aria-label={t("About {label}", { label: t(label) })} aria-expanded={showTip} onClick={() => setShowTip(!showTip)}
            className="-mx-2 -my-3 inline-flex size-11 flex-none cursor-pointer items-center justify-center focus-visible:outline-3 focus-visible:outline-leaf">
            <span className="flex size-5 items-center justify-center rounded-full border-[1.5px] border-primary text-xs font-bold text-primary">i</span>
          </button>
        )}
      </div>
      {showTip && <p className="fade rounded-xl bg-[#EAF3E3] px-3.5 py-2.5 text-[13px] leading-normal text-forest">{t(tip)}</p>}
      <div className="flex items-center overflow-hidden rounded-2xl border-[1.5px] border-[#D5E2D8] bg-surface focus-within:border-primary focus-within:ring-4 focus-within:ring-leaf/30">
        <input id={name} type="text" inputMode={whole ? "numeric" : "decimal"} autoComplete="off"
          placeholder={t(helper ? "Amount" : "Optional")} value={value} onChange={(e) => onChange(name, e.target.value)}
          // A negative entry is replaced with 0 when the field is left.
          onBlur={() => value.includes("-") && onChange(name, "0")}
          // Retyping the same 0 fires no change event, but it is still the user's own entry.
          onBeforeInput={() => onTouch(name)}
          // Select a lone 0 or the default so that typing replaces it.
          onFocus={(e) => (estimated || value === "0" || value === preset) && e.target.select()}
          onMouseUp={(e) => (estimated || value === "0" || value === preset) && e.preventDefault()}
          aria-invalid={reason ? true : undefined} aria-describedby={error ? `${name}-error` : undefined}
          className={`w-full min-w-0 flex-1 bg-transparent ${helper ? "px-3" : "px-4.5"} font-semibold text-forest tabular-nums outline-none placeholder:font-normal placeholder:text-muted/60 ${large ? "h-21 text-[40px]" : "h-14 text-xl"}`} />
        <span className={`${helper ? "pr-3 pl-1" : "px-4"} text-[13px] font-semibold whitespace-nowrap text-muted`}>{t(unit)}</span>
      </div>
      {error && <p id={`${name}-error`} role="alert" className="text-[13px] font-semibold text-[#9B2C1F]">{error}</p>}
    </div>
  );
}
