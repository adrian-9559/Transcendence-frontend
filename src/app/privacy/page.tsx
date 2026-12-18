import { PageShell } from "@/components/layout/page-shell";
import { LegalPage } from "@/components/legal/legal-page";
import { PRIVACY_DOC } from "@/data/legal";
import { serverLocale, serverT } from "@/lib/i18n-server";

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("meta.privacy.title")} — Transcendence`,
    description: t("meta.privacy.description"),
  };
}

export default function PrivacyPage() {
  return (
    <PageShell className="flex flex-1 flex-col">
      <LegalPage doc={PRIVACY_DOC} />
    </PageShell>
  );
}
