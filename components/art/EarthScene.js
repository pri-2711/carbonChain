"use client";

import { useT } from "@/components/i18n/LanguageProvider";
import { House, SolarPanel, Tree, Turbine } from "./shapes";

export default function EarthScene() {
  const t = useT();
  return (
    <svg viewBox="0 0 1160 500" preserveAspectRatio="xMidYMax slice" width="100%" height="100%" role="img"
      aria-label={t("Illustration of the Earth rising behind green hills with forests, wind turbines, solar panels and a home")}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D9ECEA" />
          <stop offset="1" stopColor="#F4F7F2" />
        </linearGradient>
        <clipPath id="globe"><circle cx="580" cy="300" r="230" /></clipPath>
      </defs>
      <rect width="1160" height="500" fill="url(#sky)" />
      <circle cx="990" cy="92" r="40" fill="#F6E3A1" />
      <g fill="#fff">
        <ellipse cx="170" cy="110" rx="70" ry="20" />
        <ellipse cx="215" cy="96" rx="42" ry="24" />
        <ellipse cx="850" cy="170" rx="60" ry="15" />
      </g>
      <circle cx="580" cy="300" r="252" fill="#fff" opacity=".55" />
      <circle cx="580" cy="300" r="230" fill="#7FB8C4" />
      <g clipPath="url(#globe)" fill="#8BBF63">
        <path d="M380 160C440 110 520 90 560 130S540 200 500 215S470 280 430 280S350 230 380 160Z" />
        <path d="M610 90C690 80 780 140 800 210S740 230 710 205S650 220 635 180S580 105 610 90Z" />
        <path d="M590 250C650 230 700 270 690 320S630 400 600 380S560 270 590 250Z" />
        <circle cx="770" cy="330" r="42" />
      </g>
      <path d="M0 372C170 300 330 318 470 370S800 430 960 352C1040 316 1110 320 1160 334V500H0Z" fill="#B7D79C" />
      <Turbine x={130} y={350} scale={1.35} />
      <Turbine x={225} y={345} scale={1} />
      <Turbine x={1075} y={335} scale={1.15} />
      <path d="M0 420C190 368 360 402 560 424S930 372 1160 402V500H0Z" fill="#8BBF63" />
      <Tree x={55} y={425} scale={1.5} />
      <Tree x={105} y={430} scale={1.1} dark />
      <Tree x={300} y={412} scale={1.2} />
      <Tree x={345} y={418} scale={0.85} dark />
      <House x={780} y={420} scale={1.15} />
      <Tree x={940} y={408} scale={1.4} dark />
      <Tree x={990} y={405} scale={1} />
      <Tree x={1100} y={416} scale={1.5} />
      <path d="M0 460C260 430 520 482 760 458S1050 440 1160 462V500H0Z" fill="#286B4B" />
      <SolarPanel x={395} y={462} scale={1.1} />
      <SolarPanel x={510} y={468} scale={1.1} />
      <SolarPanel x={625} y={466} scale={1.1} />
      <Tree x={210} y={478} scale={0.9} dark />
      <Tree x={900} y={476} scale={0.9} dark />
    </svg>
  );
}
