"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import Logo from "@/components/Logo";
import Results, { ErrorPanel, Loading } from "@/components/results/Results";
import { fillBlanks } from "@/lib/entries";
import Review from "./Review";
import StepFields from "./StepFields";
import Stepper from "./Stepper";

const REVIEW = 6;
const OUTLINE = "inline-flex min-h-12 cursor-pointer items-center rounded-full border-[1.5px] border-[#C5D6CB] bg-surface px-7 text-[15px] font-semibold text-forest";
const SOLID = "min-h-12 rounded-full bg-forest px-7 text-[15px] font-semibold text-white";

export default function Calculator() {
  const [values, setValues] = useState({});
  const [screen, setScreen] = useState(1); // 1-5 are the steps, 6 is the review
  const [done, setDone] = useState(0);
  const [autoFilled, setAutoFilled] = useState(() => new Set()); // zeros the user did not type
  const [outcome, setOutcome] = useState(null); // { loading }, { result } or { error }
  const request = useRef(0); // lets a late response be ignored

  function go(next) {
    setDone((d) => Math.max(d, next - 1));
    if (next === REVIEW) {
      setAutoFilled((old) => new Set([...old, ...Object.keys(fillBlanks({})).filter((k) => !values[k])]));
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
          body: JSON.stringify({ values: entered }),
        }),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
      const data = await response.json();
      next = response.ok ? { result: data } : { error: data.error };
    } catch {
      next = { error: "The server could not be reached, so nothing was calculated. Check your connection and try again." };
    }
    if (id === request.current) setOutcome(next);
  }

  function restart() {
    setValues({});
    setAutoFilled(new Set());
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
    <div className="min-h-dvh bg-[#EEF4EA] px-4 pt-6 pb-12 sm:px-6">
      <div className="mx-auto flex max-w-[1100px] flex-col gap-7">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/home" aria-label="Carbon Chain home"><Logo /></Link>
          <span className="text-[13px] text-muted">All fields are optional · Usage for two months</span>
        </header>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
          <Stepper current={screen} done={done} onSelect={go} />
          <main className="min-w-0 flex-1">
            {outcome?.loading && <Loading />}
            {outcome?.error && <ErrorPanel message={outcome.error} onRetry={calculate} onEdit={() => go(REVIEW)} />}
            {outcome?.result && <Results result={outcome.result} onEdit={() => go(1)} onRestart={restart} />}
            {!outcome && <form onSubmit={submit} noValidate className="flex flex-col gap-7 rounded-3xl bg-surface p-5 shadow-soft sm:p-8">
              {screen < REVIEW
                ? <StepFields key={screen} step={screen} values={values} onChange={change} onTouch={touch} />
                : <Review values={values} onEdit={go} />}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E1EAE3] pt-5">
                {screen === 1
                  ? <Link href="/home" className={OUTLINE}>Back to home</Link>
                  : <button type="button" onClick={() => go(screen - 1)} className={OUTLINE}>Back</button>}

                {screen < REVIEW ? (
                  <div className="ml-auto flex items-center gap-2">
                    <button type="button" onClick={() => go(screen + 1)} className="min-h-12 cursor-pointer px-3 text-sm font-semibold text-primary underline">Skip step</button>
                    <button type="submit" className={`${SOLID} cursor-pointer transition hover:-translate-y-0.5 hover:shadow-lift`}>
                      {screen === 5 ? "Review" : "Next"}
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={calculate} className={`${SOLID} ml-auto min-h-14 cursor-pointer text-[17px] transition hover:-translate-y-0.5 hover:shadow-lift`}>
                    Calculate My Carbon Footprint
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
