import { PageShell } from "@/components/layout/page-shell";
import { LegalPage } from "@/components/legal/legal-page";
import { TERMS_DOC } from "@/data/legal";
import { serverLocale, serverT } from "@/lib/i18n-server";

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("meta.terms.title")} — Transcendence`,
    description: t("meta.terms.description"),
  };
}

export default function TermsPage() {
  return (
    <PageShell className="flex flex-1 flex-col">
      <LegalPage doc={TERMS_DOC} />
    </PageShell>
  );
}
