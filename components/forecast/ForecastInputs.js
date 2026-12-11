"use client";

import { MAX_YEARS, seedlingsError, yearsError } from "@/lib/forecast-inputs";

function Field({ id, label, unit, value, onChange, placeholder, error }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <div className="flex items-center overflow-hidden rounded-2xl border-[1.5px] border-[#D5E2D8] bg-surface focus-within:border-primary focus-within:ring-4 focus-within:ring-leaf/30">
        <input id={id} type="text" inputMode="numeric" autoComplete="off" value={value} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-14 w-full min-w-0 flex-1 bg-transparent px-4.5 text-xl font-semibold text-forest tabular-nums outline-none placeholder:font-normal placeholder:text-muted/60" />
        <span className="px-4 text-[13px] font-semibold text-muted">{unit}</span>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="text-[13px] font-semibold text-[#9B2C1F]">{error}</p>}
    </div>
  );
}

export default function ForecastInputs({ seedlings, years, onSeedlings, onYears }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-start gap-5">
      <Field id="seedlings" label="Seedlings to plant" unit="seedlings" placeholder="Optional"
        value={seedlings} onChange={onSeedlings} error={seedlingsError(seedlings)} />
      <Field id="forecast-years" label="Forecast duration" unit="years" placeholder={`1 to ${MAX_YEARS}`}
        value={years} onChange={onYears} error={yearsError(years)} />
    </div>
  );
}
