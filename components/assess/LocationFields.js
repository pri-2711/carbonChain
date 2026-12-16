"use client";

import { useEffect, useId, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { districtsOf, hasDistricts, STATES } from "@/lib/geography";
import { Field, INPUT } from "./ui";

// State, District and the place name. One component for every page that asks where the assessment is.
// value = { state, district, city }; onChange(next). Changing the state clears the district.
export default function LocationFields({ value, onChange, placeLabel = "City, town or village" }) {
  const t = useT();
  const list = useId();
  const [suggestions, setSuggestions] = useState([]);
  const districts = districtsOf(value.state);

  // Hints while typing (needs 3 letters). They are optional: nothing here depends on them.
  useEffect(() => {
    if (!value.state || value.city.trim().length < 3) return setSuggestions([]);
    const timer = setTimeout(() => {
      fetch(`/api/location/suggest?${new URLSearchParams({ state: value.state, q: value.city })}`)
        .then((r) => r.json()).then((d) => setSuggestions(d.suggestions ?? [])).catch(() => setSuggestions([]));
    }, 400);
    return () => clearTimeout(timer);
  }, [value.state, value.city]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("State")}>
          <select value={value.state} onChange={(e) => onChange({ ...value, state: e.target.value, district: "" })} required className={INPUT} data-state>
            <option value="">{t("Choose state")}</option>
            {STATES.map((s) => <option key={s} value={s} lang="en">{s}</option>)}
          </select>
        </Field>
        <Field label={t("District")}>
          <select value={value.district} onChange={(e) => onChange({ ...value, district: e.target.value })} required disabled={!districts.length} className={INPUT} data-district>
            <option value="">{t("Choose district")}</option>
            {districts.map((d) => <option key={d} value={d} lang="en">{d}</option>)}
          </select>
        </Field>
      </div>
      {value.state && !hasDistricts(value.state) && <p role="status" className="rounded-xl bg-[#FFF6DB] px-3 py-2 text-[13px] font-semibold text-[#5C4A0E]">{t("Districts for this state are not available yet.")}</p>}
      <Field label={t(placeLabel)}>
        <input value={value.city} onChange={(e) => onChange({ ...value, city: e.target.value })} maxLength={60} required autoComplete="off" list={list} className={INPUT} data-city />
        <datalist id={list}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
      </Field>
    </>
  );
}
