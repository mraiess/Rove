"use client";

import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { useValidation } from "./validation";
import { pageTitle } from "@/lib/page-titles";
import { usePathname } from "next/navigation";
import { Moon, Sun, Languages } from "lucide-react";
import { translator, type Language } from "@/lib/i18n";

type Preferences = {
  language: Language;
  dark: boolean;
  change: (language: Language, dark: boolean) => void;
};
const Context = createContext<Preferences | null>(null);
export function Appearance({
  initialLanguage,
  initialDark,
  children,
}: {
  initialLanguage: Language;
  initialDark: boolean;
  children: ReactNode;
}) {
  const [language, setLanguage] = useState(initialLanguage);
  const [dark, setDark] = useState(initialDark);
  const path = usePathname();
  useValidation(language);
  useEffect(() => {
    const title = pageTitle(path, language);
    if (title) document.title = title;
  }, [path, language]);
  function change(next: Language, night: boolean) {
    const root = document.documentElement;
    root.lang = next;
    root.dataset.appearance = night ? "dark" : "light";
    const flags =
      "; Path=/; Max-Age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    document.cookie = "rove-language=" + next + flags;
    document.cookie = "rove-theme=" + root.dataset.appearance + flags;
    setLanguage(next);
    setDark(night);
  }
  return <Context.Provider value={{ language, dark, change }}>{children}</Context.Provider>;
}
export function useText() {
  const settings = useContext(Context);
  return translator(settings?.language ?? "fr");
}
export function PreferencesBar() {
  const settings = useContext(Context);
  if (!settings) return null;
  const { language, dark, change } = settings;
  const fr = language === "fr";
  const night = fr ? "Mode nuit" : "Dark mode";
  const label = fr ? "FR · Passer en anglais" : "EN · Switch to French";
  return (
    <div
      className="preferences"
      role="group"
      aria-label={fr ? "Langue et apparence" : "Language and appearance"}
    >
      <button
        type="button"
        onClick={() => change(fr ? "en" : "fr", dark)}
        aria-label={label}
        title={label}
      >
        <Languages aria-hidden />
        <span>{fr ? "FR" : "EN"}</span>
      </button>
      <button
        type="button"
        onClick={() => change(language, !dark)}
        aria-label={night}
        aria-pressed={dark}
        title={dark ? (fr ? "Mode clair" : "Light mode") : night}
      >
        {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
      </button>
    </div>
  );
}
