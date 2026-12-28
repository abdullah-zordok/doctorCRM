import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useState } from "react";

export type Lang = "ar" | "en";
/** Every sentence is written in both languages where it is used: tx("حفظ", "Save"). */
export type Tx = (ar: string, en: string) => string;

type Value = { lang: Lang; tx: Tx; setLang: (lang: Lang) => void; name: (x: { nameAr: string; nameEn: string }) => string };
const Context = createContext<Value | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(() => (document.documentElement.lang === "en" ? "en" : "ar"));

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = lang === "ar" ? "رِفق | نظام العيادة" : "Rifq | Clinic system";
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    try {
      localStorage.setItem("rifq-lang", next);
    } catch {
      // Private browsing: the choice lasts for this visit only.
    }
    set(next);
  }, []);

  const value = useMemo<Value>(
    () => ({
      lang,
      setLang,
      tx: (ar, en) => (lang === "ar" ? ar : en),
      name: (x) => (lang === "ar" ? x.nameAr : x.nameEn || x.nameAr)
    }),
    [lang, setLang]
  );
  return <Context value={value}>{children}</Context>;
}

export function useLang(): Value {
  const value = use(Context);
  if (!value) throw new Error("LangProvider is missing");
  return value;
}
