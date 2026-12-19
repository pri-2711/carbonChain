"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import Icon from "@/components/Icon";

export const STRATEGIES = [
  ["treesOnly", "Trees Only", ["tree"]],
  ["solarOnly", "Solar Only", ["sun"]],
  ["combined", "Both Combined (Solar + Trees)", ["tree", "sun"]],
];

// Educational alternatives shown beneath the three strategies. They open a flowchart and never change a calculation.
export const ALTERNATIVE_TABS = [
  ["algae", "Algae", ["drop"]],
  ["basalt", "Basalt", ["leaf"]],
];

// The three strategy buttons, then the two alternatives. Medium green so they read as buttons (the plantation card below is darker).
// choice is the selected key or null; onChoose(key). The panels are drawn by the caller.
export default function StrategyTabs({ choice, onChoose, ids = false, alt = null, onAlt = () => {} }) {
  const t = useT();
  const tab = (key, label, icons, on, onClick, withIds, isAlt = false) => (
    <button key={key} type="button" role={isAlt ? undefined : "tab"} id={withIds ? `tab-${key}` : undefined} aria-selected={isAlt ? undefined : on} aria-pressed={isAlt ? on : undefined}
      aria-controls={withIds ? `panel-${key}` : undefined} data-strategy={key} data-alternative={isAlt ? key : undefined}
      onClick={onClick}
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
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label={t("Reduction strategy")} className="grid gap-3 sm:grid-cols-3">
        {STRATEGIES.map(([key, label, icons]) => tab(key, label, icons, choice === key, () => onChoose(key), ids))}
      </div>
      <div role="group" aria-label={t("Other alternatives")} className="grid gap-3 sm:grid-cols-2">
        {ALTERNATIVE_TABS.map(([key, label, icons]) => tab(key, label, icons, alt === key, () => onAlt(key), false, true))}
      </div>
    </div>
  );
}
