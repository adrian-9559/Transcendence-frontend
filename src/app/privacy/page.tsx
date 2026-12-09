import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { LegalPage } from "@/components/legal/legal-page";
import { PRIVACY_DOC } from "@/data/legal";

export const metadata: Metadata = {
  title: "Privacy Policy — Transcendence",
  description:
    "Privacy Policy (EN/ES) of the Transcendence student project: what data we collect, GDPR legal bases, cookies, retention, and your rights.",
};

export default function PrivacyPage() {
  return (
    <PageShell className="flex flex-1 flex-col">
      <LegalPage doc={PRIVACY_DOC} />
    </PageShell>
  );
}
