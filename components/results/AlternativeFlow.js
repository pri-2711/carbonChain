"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage, useT } from "@/components/i18n/LanguageProvider";
import { ALTERNATIVES } from "@/lib/alternatives";
import StepArt from "./AlternativeArt";

// Step-by-step flowchart for an educational alternative (algae bottle, basalt). Every step opens a floating panel.
// Purely informational: nothing here is added to, or subtracted from, any carbon figure.
const arrow = "pointer-events-none absolute z-10 flex size-5 items-center justify-center text-lg leading-none font-bold text-[#8A9A5B]";

function StepArrows({ i, last }) {
  if (last) return null;
  const rowEnd2 = i % 2 === 1, rowEnd4 = i % 4 === 3;
  return (
    <>
      {!rowEnd2 && <span aria-hidden="true" className={`${arrow} top-1/2 -right-5 -translate-y-1/2 flex lg:hidden`}>›</span>}
      {rowEnd2 && <span aria-hidden="true" className={`${arrow} -bottom-5 left-1/2 -translate-x-1/2 flex lg:hidden`}>⌄</span>}
      {!rowEnd4 && <span aria-hidden="true" className={`${arrow} top-1/2 -right-5 hidden -translate-y-1/2 lg:flex`}>›</span>}
      {rowEnd4 && <span aria-hidden="true" className={`${arrow} -bottom-5 left-1/2 hidden -translate-x-1/2 lg:flex`}>⌄</span>}
    </>
  );
}

function StepPanel({ kind, data, index, onIndex, onClose }) {
  const t = useT();
  const { lang } = useLanguage();
  const closeRef = useRef(null);
  const dialogRef = useRef(null);
  const step = data.steps[index];
  useEffect(() => { dialogRef.current?.scrollTo({ top: 0 }); }, [index]);
  const total = data.steps.length;

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const key = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onIndex((i) => Math.min(i + 1, total - 1));
      if (e.key === "ArrowLeft") onIndex((i) => Math.max(i - 1, 0));
      const d = dialogRef.current, by = { ArrowDown: 60, ArrowUp: -60, PageDown: d?.clientHeight * 0.9, PageUp: -d?.clientHeight * 0.9, " ": d?.clientHeight * 0.9 }[e.key];
      if (d && by !== undefined && !(e.target instanceof HTMLButtonElement && e.key === " ")) { d.scrollBy({ top: by }); e.preventDefault(); }
      if (d && e.key === "Home") d.scrollTo({ top: 0 });
      if (d && e.key === "End") d.scrollTo({ top: d.scrollHeight });
    };
    document.addEventListener("keydown", key);
    // Lock the page behind the panel (both html and body), restoring whatever was there before.
    const html = document.documentElement, was = [html.style.overflow, document.body.style.overflow];
    html.style.overflow = "hidden"; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); html.style.overflow = was[0]; document.body.style.overflow = was[1]; opener?.focus?.(); };
  }, [onClose, onIndex, total]);

  // Drawn in a portal on <body>: an ancestor with a transform or animation would otherwise become the containing block
  // of "fixed", so the overlay would be laid out inside the page instead of over the viewport.
  return createPortal(
    <div className="fixed inset-0 z-[2000000000] flex items-center justify-center overscroll-contain bg-[#2B2418]/55 p-0 sm:p-6" data-step-overlay onClick={onClose}>
      {/* One scroll container only: the dialog itself. Header and footer are sticky inside it, so they stay reachable. */}
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="alt-step-title" data-step-panel tabIndex={-1} onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-3xl self-end overflow-y-auto overscroll-contain rounded-t-2xl bg-[#FBF8F0] shadow-lift outline-none sm:self-center sm:rounded-2xl">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-[#E7E1D0] bg-[#FBF8F0] px-4 py-3 text-forest">
          <span className="flex size-9 flex-none items-center justify-center rounded-full bg-[#E9E2CE] font-heading text-base font-extrabold">{step.id}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-muted">{t("Step {n} of {total}", { n: step.id, total })}</p>
            <h3 id="alt-step-title" className="font-heading text-lg leading-tight font-extrabold">{step.title[lang]}</h3>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t("Close")} data-step-close
            className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-full bg-[#EFEBDD] text-xl text-forest hover:bg-[#E4DFCC] focus-visible:outline-3 focus-visible:outline-leaf">×</button>
        </header>

        <div className="flow-root px-4 py-4 sm:px-6">
          {/* The illustration floats top-left; the text wraps beside it, then the rest uses the full width. */}
          <StepArt kind={kind} id={step.id} className="mb-3 aspect-[4/3] w-full rounded-xl border border-[#E7E1D0] sm:float-left sm:mr-5 sm:mb-2 sm:w-56" />
          <p className="mb-2 font-semibold text-forest">{step.poster[lang]}</p>
          <p className="leading-relaxed text-text">{step.explain[lang]}</p>
          <section className="clear-both pt-4">
            <h4 className="mb-2 font-heading text-base font-bold text-forest">{t("Procedure")}</h4>
            <ol className="flex list-decimal flex-col gap-1.5 pl-5 leading-relaxed marker:font-bold marker:text-[#8B6B4A]">
              {step.how.map((h, i) => <li key={i}>{h[lang]}</li>)}
            </ol>
          </section>
          <section className="mt-4 rounded-xl border border-[#E4C9B8] bg-[#FAF0E8] px-4 py-3">
            <h4 className="mb-1 font-heading text-base font-bold text-[#8A2F1B]">{t("Precautions")}</h4>
            <ul className="flex list-disc flex-col gap-1 pl-5 leading-relaxed text-[#5C2112]">
              {step.care.map((c, i) => <li key={i}>{c[lang]}</li>)}
            </ul>
          </section>
        </div>

        <footer className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-[#E7E1D0] bg-[#FBF8F0] px-4 py-3">
          <button type="button" data-step-prev disabled={index === 0} onClick={() => onIndex(index - 1)}
            className="min-h-10 cursor-pointer rounded-full border border-[#B9AE8F] px-4 font-bold text-forest hover:bg-[#F1ECDC] disabled:cursor-not-allowed disabled:opacity-40">← {t("Previous step")}</button>
          <button type="button" data-step-next disabled={index === total - 1} onClick={() => onIndex(index + 1)}
            className="min-h-10 cursor-pointer rounded-full bg-forest px-4 font-bold text-white hover:bg-primary disabled:cursor-not-allowed disabled:opacity-40">{t("Next step")} →</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

export default function AlternativeFlow({ kind, onClose }) {
  const t = useT();
  const { lang } = useLanguage();
  const data = ALTERNATIVES[kind];
  const [open, setOpen] = useState(null); // index of the step whose panel is open
  const [last, setLast] = useState(null); // the step opened most recently, kept highlighted
  useEffect(() => { if (open !== null) setLast(open); }, [open]);
  const closePanel = useCallback(() => setOpen(null), []);
  if (!data) return null;

  return (
    <article className="flex flex-col gap-5 rounded-3xl border border-[#E1E4D8] bg-surface p-5 shadow-soft sm:p-7" data-alt-flow={kind} aria-label={data.title[lang]}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-primary">{t("Educational alternative")}</p>
          <h3 className="font-heading text-2xl font-extrabold text-forest">{data.title[lang]}</h3>
          <p className="mt-1 text-[15px] leading-relaxed text-muted">{data.intro[lang]}</p>
        </div>
        <button type="button" data-alt-close onClick={onClose}
          className="min-h-11 cursor-pointer rounded-full border-2 border-primary px-5 font-bold text-primary hover:bg-[#EAF3E3] focus-visible:outline-3 focus-visible:outline-leaf">{t("Close flowchart")}</button>
      </div>

      <p role="note" className="flex gap-3 rounded-2xl border-2 border-[#E4B7A8] bg-[#FBEFEA] px-4 py-3 leading-relaxed font-semibold text-[#8A2F1B]">
        <span aria-hidden="true" className="text-xl">⚠</span><span>{data.warning[lang]}</span>
      </p>

      <p className="text-sm text-muted">{t("Select any step to read its explanation, procedure and precautions.")}</p>
      <ol className="grid grid-cols-2 gap-x-8 gap-y-9 lg:grid-cols-4">
        {data.steps.map((s, i) => (
          <li key={s.id} className="relative">
            <button type="button" data-flow-step={s.id} data-current={last === i ? "true" : undefined} onClick={() => setOpen(i)} aria-haspopup="dialog"
              className={`group flex h-full w-full cursor-pointer flex-col gap-3 rounded-2xl border bg-[#FBF8F0] p-3 text-left transition duration-150 hover:border-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-leaf ${last === i ? "border-primary ring-2 ring-primary/25" : "border-[#E1E4D8]"}`}>
              <StepArt kind={kind} id={s.id} className="aspect-[4/3] w-full overflow-hidden rounded-xl" />
              <span className="flex items-center gap-2.5 px-1 pb-1">
                <span className={`flex size-7 flex-none items-center justify-center rounded-full text-sm font-bold ${last === i ? "bg-primary text-white" : "bg-[#E9EDDD] text-forest"}`}>{s.id}</span>
                <span className="font-heading text-[15px] leading-tight font-bold text-forest">{s.title[lang]}</span>
              </span>
            </button>
            <StepArrows i={i} last={i === data.steps.length - 1} />
          </li>
        ))}
      </ol>

      {open !== null && <StepPanel kind={kind} data={data} index={open} onIndex={setOpen} onClose={closePanel} />}
    </article>
  );
}
