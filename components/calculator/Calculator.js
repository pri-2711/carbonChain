"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Logo from "@/components/Logo";
import { tariffFor } from "@/lib/location";
import { useProfile } from "@/lib/profile";
import Results, { ErrorPanel, Loading } from "@/components/results/Results";
import { FIELDS, fillBlanks } from "@/lib/entries";
import Review from "./Review";
import StepFields from "./StepFields";
import Stepper from "./Stepper";

const REVIEW = 6;
const SNAPSHOT = "carbon-chain-results"; // the finished result, kept in this tab so the plantation page can return to it
// Fields that start with a default. The form shows it; it is not sent as the user's own entry.
const PRESET_KEYS = Object.keys(FIELDS).filter((k) => FIELDS[k].default);
const presetValues = () => Object.fromEntries(PRESET_KEYS.map((k) => [k, FIELDS[k].default]));
const OUTLINE = "inline-flex min-h-12 cursor-pointer items-center rounded-full border-[1.5px] border-[#C5D6CB] bg-surface px-7 text-[15px] font-semibold text-forest";
const SOLID = "min-h-12 rounded-full bg-forest px-7 text-[15px] font-semibold text-white";

export default function Calculator() {
  const t = useT();
  const { profile, ready } = useProfile();
  const name = profile.name;
  const found = tariffFor(profile);
  // "assumed": the place was not the district's own name and could not be found, so it is treated as a village
  const electricity = { tariff: found.supported ? found.tariff : null, assumed: found.supported && profile.settlement?.basis === "assumed", place: profile.city };
  const [prices, setPrices] = useState(null); // fuel prices for the assessment location, from /api/fuel-prices
  const [values, setValues] = useState(presetValues);
  const [screen, setScreen] = useState(1); // 1-5 are the steps, 6 is the review
  const [done, setDone] = useState(0);
  const [autoFilled, setAutoFilled] = useState(() => new Set(PRESET_KEYS)); // zeros and defaults the user did not type
  const [outcome, setOutcome] = useState(null); // { loading }, { result } or { error }
  const request = useRef(0); // lets a late response be ignored

  useEffect(() => {
    if (!ready) return;
    const query = new URLSearchParams({ city: profile.city, district: profile.district });
    fetch(`/api/fuel-prices?${query}`).then((r) => r.json()).then(setPrices).catch(() => setPrices({ available: false, reason: "no_data" }));
  }, [ready, profile.city, profile.district]);

  // Coming back from the plantation page: show the same result without calculating again.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("results") !== "1") return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(SNAPSHOT));
      if (!saved?.result) return;
      setValues(saved.values);
      setAutoFilled(new Set(saved.autoFilled));
      setDone(5);
      setScreen(REVIEW);
      setOutcome({ result: saved.result, extras: saved.extras ?? {} });
    } catch { /* nothing to restore */ }
  }, []);

  function go(next) {
    setDone((d) => Math.max(d, next - 1));
    if (next === REVIEW) {
      const filled = fillBlanks(values);
      setAutoFilled((old) => new Set([...old, ...Object.keys(filled).filter((k) => !values[k] && filled[k] !== "")]));
      setValues(fillBlanks);
    }
    request.current += 1;
    setOutcome(null);
    setScreen(next);
    window.scrollTo(0, 0);
  }

  function touch(name) {
    setAutoFilled((old) => (old.has(name) ? new Set([...old].filter((k) => k !== name)) : old));
  }

  // A reference value shown in a box. It is not counted as the user's own entry until they use it.
  function preset(name, text) {
    setValues((v) => ({ ...v, [name]: text }));
    setAutoFilled((old) => new Set([...old, name]));
  }

  function change(name, text) {
    touch(name);
    setValues((v) => ({ ...v, [name]: text }));
  }

  async function calculate() {
    const id = ++request.current;
    const entered = Object.fromEntries(Object.entries(values).filter(([k]) => !autoFilled.has(k)));
    setOutcome({ loading: true });
    window.scrollTo(0, 0);
    let next;
    try {
      const [response] = await Promise.all([
        fetch("/api/calculate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ values: entered, tariff: electricity.tariff ?? undefined }),
        }),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
      const data = await response.json();
      next = response.ok ? { result: data } : { error: data.error };
    } catch {
      next = { error: "The server could not be reached, so nothing was calculated. Check your connection and try again." };
    }
    if (id === request.current) {
      setOutcome(next);
      if (next.result) sessionStorage.setItem(SNAPSHOT, JSON.stringify({ values, autoFilled: [...autoFilled], result: next.result, extras: {} }));
    }
  }

  function restart() {
    sessionStorage.removeItem(SNAPSHOT);
    setValues(presetValues());
    setAutoFilled(new Set(PRESET_KEYS));
    setDone(0);
    request.current += 1;
    setOutcome(null);
    setScreen(1);
    window.scrollTo(0, 0);
  }

  // Enter in a field submits the form, which moves to the next screen.
  function submit(event) {
    event.preventDefault();
    if (screen < REVIEW) go(screen + 1);
  }

  return (
    <div className="min-h-dvh bg-[#EEF4EA] px-4 pt-16 pb-12 sm:px-6">
      <div className="mx-auto flex max-w-[1100px] flex-col gap-7">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/home" aria-label={t("Carbon Chain home")}><Logo /></Link>
          <span className="text-[13px] text-muted">{t("All fields are optional · Usage for two months")}</span>
          <Link href="/home" className="inline-flex min-h-11 items-center rounded-full border-[1.5px] border-[#C5D6CB] bg-surface px-5 text-sm font-semibold text-forest">{t("Back to Home")}</Link>
        </header>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
          <Stepper current={screen} done={done} onSelect={go} />
          <main className="min-w-0 flex-1">
            {outcome?.loading && <Loading />}
            {outcome?.error && <ErrorPanel message={outcome.error} onRetry={calculate} onEdit={() => go(REVIEW)} />}
            {outcome?.result && <Results result={outcome.result} values={values} autoFilled={autoFilled} onEdit={() => go(1)} onRestart={restart} name={name} extras={outcome.extras} />}
            {!outcome && <form onSubmit={submit} noValidate className="flex flex-col gap-7 rounded-3xl bg-surface p-5 shadow-soft sm:p-8">
              {screen < REVIEW
                ? <StepFields key={screen} step={screen} values={values} onChange={change} onTouch={touch} onPreset={preset} electricity={electricity} prices={prices} />
                : <Review values={values} onEdit={go} electricity={electricity} />}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E1EAE3] pt-5">
                {screen === 1
                  ? <Link href="/home" className={OUTLINE}>{t("Back to Home")}</Link>
                  : <button type="button" onClick={() => go(screen - 1)} className={OUTLINE}>{t("Back")}</button>}

                {screen < REVIEW ? (
                  <div className="ml-auto flex items-center gap-2">
                    <button type="button" onClick={() => go(screen + 1)} className="min-h-12 cursor-pointer px-3 text-sm font-semibold text-primary underline">{t("Skip step")}</button>
                    <button type="submit" className={`${SOLID} cursor-pointer transition hover:-translate-y-0.5 hover:shadow-lift`}>
                      {screen === 5 ? t("Review") : t("Next")}
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={calculate} className={`${SOLID} ml-auto min-h-14 cursor-pointer text-[17px] transition hover:-translate-y-0.5 hover:shadow-lift`}>
                    {t("Calculate My Carbon Footprint")}
                  </button>
                )}
              </div>
            </form>}
          </main>
        </div>
      </div>
    </div>
  );
}
