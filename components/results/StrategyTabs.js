"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import Icon from "@/components/Icon";

export const STRATEGIES = [
  ["treesOnly", "Trees Only", ["tree"]],
  ["solarOnly", "Solar Only", ["sun"]],
  ["combined", "Both Combined (Solar + Trees)", ["tree", "sun"]],
];

// The three strategy buttons. Medium green so they read as buttons (the plantation card below is darker).
// choice is the selected key or null; onChoose(key). The panels are drawn by the caller.
export default function StrategyTabs({ choice, onChoose, ids = false }) {
  const t = useT();
  return (
    <div role="tablist" aria-label={t("Reduction strategy")} className="grid gap-3 sm:grid-cols-3">
      {STRATEGIES.map(([key, label, icons]) => {
        const on = choice === key;
        return (
          <button key={key} type="button" role="tab" id={ids ? `tab-${key}` : undefined} aria-selected={on} aria-controls={ids ? `panel-${key}` : undefined} data-strategy={key}
            onClick={() => onChoose(key)}
            className={`group flex min-h-20 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left shadow-soft transition duration-150 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-leaf ${on
              ? "border-forest bg-primary text-white shadow-lift"
              : "border-[#9CC47F] bg-[#C9E2B4] text-forest hover:-translate-y-0.5 hover:border-primary hover:bg-[#B8D9A0] hover:shadow-lift"}`}>
            <span className={`flex h-11 min-w-11 flex-none items-center justify-center gap-0.5 rounded-xl px-1.5 ${on ? "bg-white/20" : "bg-white/60"}`}>
              {icons.map((name) => <Icon key={name} name={name} size={icons.length > 1 ? 20 : 26} color={on ? "#FFFFFF" : "#173D32"} />)}
            </span>
            <span className="flex-1 font-heading text-base leading-tight font-bold">{t(label)}</span>
            <span aria-hidden="true" className={`flex-none text-lg font-bold transition ${on ? "" : "opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100"}`}>{on ? "✓" : "›"}</span>
          </button>
        );
      })}
    </div>
  );
}
