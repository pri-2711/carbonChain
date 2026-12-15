"use client";

import { LANGUAGES } from "@/lib/i18n/translate";
import { useLanguage } from "./LanguageProvider";

export default function LanguageSwitcher({ className = "" }) {
  const { lang, setLang } = useLanguage();
  return (
    <div role="group" aria-label="Language · ભાષા · भाषा" className={`inline-flex rounded-full border-[1.5px] border-[#C5D6CB] bg-surface p-0.5 ${className}`}>
      {LANGUAGES.map(({ code, name }) => (
        <button key={code} type="button" lang={code} aria-pressed={lang === code} onClick={() => setLang(code)}
          className={`min-h-9 cursor-pointer rounded-full px-3 text-[13px] font-semibold focus-visible:outline-3 focus-visible:outline-leaf ${lang === code ? "bg-forest text-white" : "text-forest"}`}>
          {name}
        </button>
      ))}
    </div>
  );
}
