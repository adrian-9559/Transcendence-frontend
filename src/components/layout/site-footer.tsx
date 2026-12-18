"use client";

import Link from "next/link";
import { useLanguage } from "@/components/i18n/language-provider";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";

/* Sin rastro del header aquí a propósito: el `SiteHeader` se oculta en
   `/` y `/signin`, así que el footer es la única vía permanente a lo
   legal desde todas las páginas, incluido el menú principal. */
export function SiteFooter() {
  const { t } = useLanguage();
  return (
    <footer className="relative z-10 border-t border-vector-line bg-void">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <p className="hud-chip text-vector-dim">
          LUNAR LANDER
        </p>
        <div className="flex items-center gap-5">
          <nav aria-label={t("footer.legal")} className="flex items-center gap-5">
            <Link
              href="/privacy"
              className="hud-chip text-vector-dim transition-colors hover:text-neon"
            >
              {t("footer.privacy")}
            </Link>
            <Link
              href="/terms"
              className="hud-chip text-vector-dim transition-colors hover:text-neon"
            >
              {t("footer.terms")}
            </Link>
            <a
              href="mailto:transcendance@gmail.com"
              className="hud-chip text-vector-dim transition-colors hover:text-neon"
            >
              {t("footer.contact")}
            </a>
          </nav>
          <LanguageSwitcher />
        </div>
      </div>
    </footer>
  );
}
