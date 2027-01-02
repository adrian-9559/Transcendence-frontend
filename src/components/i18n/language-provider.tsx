"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  DICTIONARIES,
  translateMessage,
  type DictKey,
  type Locale,
} from "@/lib/i18n";

type LanguageContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
  /** Traduce un mensaje en inglés de las rutas `/api/*` o de las server actions. */
  tm: (message: string | null | undefined) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const router = useRouter();
  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem("ll-locale", next);
    } catch {
      // Sin almacenamiento: la cookie sigue llevando el idioma.
    }
    document.cookie = `ll-locale=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    /* Lo que pinta el servidor (títulos de página, título de la
       pestaña) se vuelve a pedir con la cookie nueva. No recarga la
       página ni pierde el estado de los componentes de cliente. */
    router.refresh();
  }, [router]);

  const t = useCallback(
    (key: DictKey, vars?: Record<string, string | number>) => {
      let text = DICTIONARIES[locale][key] ?? DICTIONARIES.es[key] ?? key;
      if (vars) {
        for (const [name, value] of Object.entries(vars)) {
          text = text.replaceAll(`{${name}}`, String(value));
        }
      }
      return text;
    },
    [locale],
  );

  const tm = useCallback(
    (message: string | null | undefined) =>
      message ? translateMessage(message, locale) : "",
    [locale],
  );

  const value = useMemo(
    () => ({ locale, setLocale, t, tm }),
    [locale, setLocale, t, tm],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage debe usarse dentro de <LanguageProvider>");
  }
  return ctx;
}

/** Atajo: solo el traductor. */
export function useTranslation() {
  return useLanguage().t;
}
