"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { kg, UNIT } from "./format";

export const STATUS = {
  debit: ["Net Carbon Debit", "Carbon debit remaining"],
  "net-zero": ["Net Carbon Balance", "Net Zero balance"],
  "net-negative": ["Net Carbon Balance", "Net Zero reached: offsets exceed emissions"],
  "zero-reported": ["Net Carbon Balance", "Zero emissions reported"],
};

function Ring({ progress }) {
  const t = useT();
  const percent = Math.floor(progress * 100);
  const around = 2 * Math.PI * 80;
  return (
    <div className="relative size-48 flex-none">
      <svg width="192" height="192" viewBox="0 0 190 190" role="img" aria-label={t("Net Zero progress: {n}% of gross emissions offset", { n: percent })}>
        <circle cx="95" cy="95" r="80" fill="none" stroke="#2E5A4B" strokeWidth="18" />
        {progress > 0 && (
          <circle cx="95" cy="95" r="80" fill="none" stroke="#8BBF63" strokeWidth="18" strokeLinecap="round"
            strokeDasharray={`${progress * around} ${around}`} transform="rotate(-90 95 95)" />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <strong className="text-4xl tabular-nums">{percent}%</strong>
        <span className="text-xs text-[#CFE6BE]">{t("toward Net Zero")}</span>
      </div>
    </div>
  );
}

export default function NetHero({ result }) {
  const t = useT();
  const { status, net, gross, sequestration, progress } = result;
  const [title, badge] = STATUS[status];
  return (
    <section className="flex flex-wrap items-center justify-between gap-8 rounded-[28px] bg-forest p-6 text-white sm:p-8">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
        <h1 className="text-[15px] font-semibold text-[#CFE6BE]">{t(title)}</h1>
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <strong className="font-heading text-[clamp(48px,9vw,76px)] leading-none font-extrabold tracking-[-0.03em] tabular-nums">{kg(net)}</strong>
          <span className="text-[#CFE6BE]">{t(UNIT)}</span>
        </div>
        <span className="self-start rounded-full bg-leaf px-4 py-2 text-[13px] font-bold text-[#10291F]">{t(badge)}</span>
        <span className="text-[13px] text-[#CFE6BE] tabular-nums">E_Net = E_Total − S_Total = {kg(gross)} − {kg(sequestration.total)}</span>
      </div>
      {progress !== null && <Ring progress={progress} />}
    </section>
  );
}
