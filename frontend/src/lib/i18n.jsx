// Shared language state for the whole BLOODAXIS front end.
// Bangla is the default on first load. The visitor's choice is remembered
// in localStorage after that, and <html lang> follows the active language.
//
// Root cause of the broken toggle (v3.2.1): the only language state lived
// inside VideoHero as a local useState("en"). Nothing else on the page
// read it, so switching it changed the hero and nothing else. This
// provider owns the language for the entire tree, and every component
// reads its strings through useLang, so one toggle switches the whole page.
"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { COPY, lookup } from "@/lib/copy";

const STORAGE_KEY = "bloodaxis_language";
const DEFAULT_LANG = "bn";

const LanguageContext = createContext({
  lang: DEFAULT_LANG,
  setLang: () => {},
  toggleLang: () => {},
  t: (key) => lookup(DEFAULT_LANG, key),
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(DEFAULT_LANG);

  // First load: honour a saved choice, otherwise stay on Bangla.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "bn") {
        setLangState(saved);
      }
    } catch {
      // Storage unavailable: stay on the Bangla default.
    }
  }, []);

  // Keep <html lang> and the saved choice in step with the active language.
  useEffect(() => {
    try {
      document.documentElement.lang = lang;
    } catch {
      // Not in a browser (SSR): nothing to sync.
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Storage unavailable: the in memory language still applies.
    }
  }, [lang]);

  const setLang = useCallback((next) => {
    if (next === "en" || next === "bn") setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === "bn" ? "en" : "bn"));
  }, []);

  const t = useCallback((key) => lookup(lang, key), [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

// Safe outside a provider too: pages that render the dashboard on its own
// (donors, requests, organizations, admin) still get Bangla copy instead
// of crashing when no LanguageProvider wraps them.
export function useLang() {
  const ctx = useContext(LanguageContext);
  if (ctx) return ctx;
  return {
    lang: DEFAULT_LANG,
    setLang: () => {},
    toggleLang: () => {},
    t: (key) => lookup(DEFAULT_LANG, key),
  };
}

export { COPY };
