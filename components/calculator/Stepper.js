import { useT } from "@/components/i18n/LanguageProvider";
import { STEPS } from "@/lib/entries";

// current is 1-5, or 6 on the review screen. done is the number of completed steps.
export default function Stepper({ current, done, onSelect }) {
  const t = useT();
  return (
    <nav aria-label={t("Calculator progress")} className="flex flex-col gap-3 lg:sticky lg:top-6 lg:w-60 lg:flex-none lg:gap-5">
      <ol className="flex lg:flex-col">
        {STEPS.map(({ title }, i) => {
          const n = i + 1;
          const active = n === current;
          const complete = !active && n <= done;
          const circle = complete ? "border-primary bg-primary text-white"
            : active ? "border-forest bg-forest text-white ring-4 ring-leaf/40 lg:ring-6"
              : "border-[#B4C9BC] bg-surface text-muted";
          return (
            <li key={title} className={`flex items-center lg:flex-none lg:flex-col lg:items-stretch ${n < STEPS.length ? "flex-1" : ""}`}>
              <button type="button" onClick={() => onSelect(n)} aria-current={active ? "step" : undefined}
                data-step={n} aria-label={`${t("Step {n} of 5", { n })}: ${t(title)}${complete ? ` (${t("completed")})` : ""}`}
                className="flex min-h-12 cursor-pointer items-center gap-3.5 rounded-full text-left focus-visible:outline-3 focus-visible:outline-leaf">
                <span className={`flex size-11 flex-none items-center justify-center rounded-full border-2 text-[15px] font-bold transition-all duration-400 ${circle}`}>
                  {complete ? "✓" : n}
                </span>
                <span className={`hidden text-sm text-forest lg:inline ${active ? "font-bold" : "font-medium"}`}>{t(title)}</span>
              </button>
              {n < STEPS.length && (
                <span aria-hidden="true" className="mx-1.5 h-1 flex-1 overflow-hidden rounded bg-[#D8E5D6] lg:my-1.5 lg:mr-0 lg:ml-5 lg:h-9.5 lg:w-1 lg:flex-none">
                  <span className={`block rounded bg-primary transition-all duration-600 lg:w-full ${n <= done ? "h-full w-full" : "h-full w-0 lg:h-0"}`} />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <span aria-live="polite" className="text-[13px] font-semibold text-primary">
        {current > STEPS.length ? t("All 5 steps complete") : t("{n} of 5 steps complete", { n: done })}
      </span>
    </nav>
  );
}
