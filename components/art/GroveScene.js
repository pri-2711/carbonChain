"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { Tree } from "./shapes";

export default function GroveScene({ className = "h-60" }) {
  const t = useT();
  return (
    <svg viewBox="0 0 520 240" width="100%" preserveAspectRatio="xMidYMax slice" role="img"
      aria-label={t("A grove of planted trees")} className={`block ${className}`}>
      <rect width="520" height="240" fill="#EAF3E3" />
      <path d="M0 165C140 125 330 185 520 135V240H0Z" fill="#B7D79C" />
      <Tree x={90} y={180} scale={1.6} />
      <Tree x={430} y={175} scale={1.8} dark />
      <path d="M0 205C170 185 350 225 520 198V240H0Z" fill="#8BBF63" />
      <Tree x={180} y={212} scale={2.2} dark />
      <Tree x={265} y={218} scale={2.6} />
      <Tree x={350} y={214} scale={1.9} dark />
      <Tree x={45} y={222} scale={1.1} />
    </svg>
  );
}
