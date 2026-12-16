"use client";

import { usePathname } from "next/navigation";
import { createContext, createElement, Fragment, useContext, useEffect, useState } from "react";
import { LANGUAGES, parts, translate } from "@/lib/i18n/translate";

const STORAGE_KEY = "carbon-chain-language";
// The same titles the pages declare in English for their metadata.
export const PAGE_TITLES = {
  "/": "Carbon Chain",
  "/home": "Carbon Chain: calculate your carbon footprint",
  "/calculator": "Carbon footprint calculator",
  "/assess": "Choose your assessment",
  "/assess/community": "Village or city assessment",
  "/plantation": "Find Plantation Organisations & Nurseries Near You",
  "/report": "Report preview",
  "/plant-trees": "Plant trees with an organisation",
  "/plant-trees/organisation": "Organisation profile",
  "/plant-trees/drive": "Plantation drive",
};
export const PAGE_DESCRIPTION = "A Carbon Footprint Transparency Platform";
const Context = createContext({ lang: "en", setLang: () => {} });

export function LanguageProvider({ children }) {
  const [lang, setState] = useState("en");

  // Read the saved choice after the first render, so server and browser HTML match.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (LANGUAGES.some((l) => l.code === saved)) setState(saved);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Keep other open tabs in the same language.
  useEffect(() => {
    const follow = (e) => {
      if (e.key === STORAGE_KEY && LANGUAGES.some((l) => l.code === e.newValue)) setState(e.newValue);
    };
    window.addEventListener("storage", follow);
    return () => window.removeEventListener("storage", follow);
  }, []);

  // Tab title and description. Next.js writes the English ones on navigation, so watch and re-apply.
  const pathname = usePathname();
  useEffect(() => {
    const title = translate(lang, PAGE_TITLES[pathname] ?? "Carbon Chain");
    const description = translate(lang, PAGE_DESCRIPTION);
    const apply = () => {
      if (document.title !== title) document.title = title;
      const meta = document.querySelector('meta[name="description"]');
      if (meta && meta.content !== description) meta.content = description;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true });
    return () => observer.disconnect();
  }, [lang, pathname]);

  const setLang = (code) => {
    setState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {}
  };

  return <Context.Provider value={{ lang, setLang }}>{children}</Context.Provider>;
}

export const useLanguage = () => useContext(Context);

// t(text, params) returns a string. If a param is a React element, it returns elements.
export function useT() {
  const { lang } = useLanguage();
  return (text, params) => {
    if (params && Object.values(params).some((v) => typeof v === "object" && v !== null)) {
      return createElement(Fragment, null, ...parts(lang, text, params));
    }
    return translate(lang, text, params);
  };
}

// The same, as an element, for server components.
export function T({ k }) {
  return useT()(k);
}
