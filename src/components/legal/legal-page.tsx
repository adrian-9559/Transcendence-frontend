"use client";

import Link from "next/link";
import { PagePanel } from "@/components/layout/page-shell";
import {
  LEGAL_CONTACT_EMAIL,
  type LegalDoc,
  type LegalLang,
} from "@/data/legal";
import { useLanguage } from "@/components/i18n/language-provider";

const LANGS: { id: LegalLang; label: string }[] = [
  { id: "en", label: "EN" },
  { id: "es", label: "ES" },
  { id: "fr", label: "FR" },
];

const OTHER_LINK = {
  privacy: { href: "/terms", key: "footer.terms" },
  terms: { href: "/privacy", key: "footer.privacy" },
} as const;

export function LegalPage({ doc }: { doc: LegalDoc }) {
  const { locale: lang, setLocale, t } = useLanguage();
  const other = OTHER_LINK[doc.slug];

  return (
    <PagePanel className="mx-auto w-full max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="hud hud-label">{"// LEGAL"}</p>
        {/* Conmutador de idioma: una sola URL por documento, el texto
            cambia en cliente sin duplicar rutas ni SEO. */}
        <div
          role="group"
          aria-label={t("language.label")}
          className="flex overflow-hidden border border-vector-line"
        >
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLocale(l.id)}
              aria-pressed={lang === l.id}
              className={`hud-chip px-3 py-2 transition-colors ${
                lang === l.id
                  ? "bg-neon text-void"
                  : "text-vector-dim hover:text-vector"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <h1 className="hud glow-text mt-4 text-xl">{doc.title[lang]}</h1>
      <p className="mt-2 text-sm text-vector-dim">
        {t("legal.updated")}{" "}
        <time dateTime={doc.updated}>{doc.updated}</time>
      </p>

      <article lang={lang} className="mt-6 space-y-8">
        <p className="text-lg leading-relaxed text-vector">{doc.intro[lang]}</p>

        {doc.sections.map((section) => (
          <section key={section.id} aria-labelledby={`legal-${section.id}`}>
            <h2
              id={`legal-${section.id}`}
              className="hud text-sm text-vector"
            >
              {section.heading[lang]}
            </h2>
            <div className="mt-3 space-y-3">
              {section.paragraphs[lang].map((p, i) => (
                <p key={i} className="leading-relaxed text-vector-dim">
                  {p}
                </p>
              ))}
            </div>
          </section>
        ))}

        <p className="border-t border-vector-line pt-4 text-vector-dim">
          {`${t("footer.contact")}: `}
          <a
            href={`mailto:${LEGAL_CONTACT_EMAIL}`}
            className="text-vector underline underline-offset-4 hover:text-neon"
          >
            {LEGAL_CONTACT_EMAIL}
          </a>
          {" · "}
          <Link
            href={other.href}
            className="text-vector underline underline-offset-4 hover:text-neon"
          >
            {t(other.key)}
          </Link>
        </p>
      </article>
    </PagePanel>
  );
}
