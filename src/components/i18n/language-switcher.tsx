"use client";

import { LOCALES, LOCALE_LABELS } from "@/lib/i18n";
import { useLanguage } from "@/components/i18n/language-provider";

/** Selector ES/EN/FR: persiste en cookie + localStorage (lo lee el layout). */
export function LanguageSwitcher() {
  const { locale, setLocale, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t("language.label")}
      className="flex overflow-hidden border border-vector-line"
    >
      {LOCALES.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => setLocale(id)}
          aria-pressed={locale === id}
          className={`hud-chip px-2.5 py-1.5 transition-colors ${
            locale === id
              ? "bg-neon text-void"
              : "text-vector-dim hover:text-vector"
          }`}
        >
          {LOCALE_LABELS[id]}
        </button>
      ))}
    </div>
  );
}
