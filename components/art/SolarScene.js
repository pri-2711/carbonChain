"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { House, SolarPanel } from "./shapes";

export default function SolarScene({ className = "h-60" }) {
  const t = useT();
  return (
    <svg viewBox="0 0 520 240" width="100%" preserveAspectRatio="xMidYMax slice" role="img"
      aria-label={t("Solar panels beside a home")} className={`block ${className}`}>
      <rect width="520" height="240" fill="#E3F0F2" />
      <circle cx="430" cy="58" r="30" fill="#F2D675" />
      <path d="M0 175C130 135 300 190 520 150V240H0Z" fill="#B7D79C" />
      <House x={40} y={205} scale={1.2} />
      <path d="M0 205C170 185 350 225 520 198V240H0Z" fill="#8BBF63" />
      <SolarPanel x={215} y={212} scale={1.25} />
      <SolarPanel x={340} y={214} scale={1.25} />
    </svg>
  );
}
