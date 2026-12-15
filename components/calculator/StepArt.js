"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { SolarPanel, Tree } from "@/components/art/shapes";

export function BillGuide() {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-4.5 rounded-[18px] bg-background p-4.5">
      <svg width="120" height="104" viewBox="0 0 120 104" role="img" aria-label={t("Electricity bill with the units consumed line highlighted")}>
        <rect x="14" y="4" width="92" height="96" rx="8" fill="#fff" stroke="#C5D6CB" />
        <path d="M26 20h46M26 30h68M26 40h56" stroke="#C5D6CB" strokeWidth="4" strokeLinecap="round" />
        <rect x="22" y="50" width="76" height="22" rx="6" fill="#DCEDCE" stroke="#286B4B" />
        <text x="29" y="65" fontSize="10" fontWeight="700" fill="#173D32">{t("Units (kWh)")}</text>
        <path d="M26 84h68M26 93h40" stroke="#C5D6CB" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <p className="flex-[1_1_220px] text-sm leading-relaxed">
        {t("On your electricity bill, look for {term}. One unit equals 1 kWh. Enter the total for two months: if you are billed monthly, add your last two bills.", {
          term: <strong>{t("Units Consumed")}</strong>,
        })}
      </p>
    </div>
  );
}

export function RooftopArt() {
  const t = useT();
  return (
    <div className="overflow-hidden rounded-[18px]">
      <svg viewBox="0 0 600 120" width="100%" preserveAspectRatio="xMidYMax slice" role="img" aria-label={t("Rooftop solar panels in the sun")} className="block h-30">
        <rect width="600" height="120" fill="#E3F0F2" />
        <circle cx="520" cy="34" r="20" fill="#F2D675" />
        <path d="M0 96C150 70 400 112 600 82V120H0Z" fill="#B7D79C" />
        <SolarPanel x={150} y={102} scale={1.1} />
        <SolarPanel x={262} y={102} scale={1.1} />
        <SolarPanel x={374} y={102} scale={1.1} />
        <Tree x={70} y={104} scale={1.1} />
      </svg>
    </div>
  );
}
