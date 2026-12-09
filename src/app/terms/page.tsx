import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { LegalPage } from "@/components/legal/legal-page";
import { TERMS_DOC } from "@/data/legal";

export const metadata: Metadata = {
  title: "Terms of Service — Transcendence",
  description:
    "Terms of Service (EN/ES) of the Transcendence student project: acceptable use, accounts, content, availability, and liability.",
};

export default function TermsPage() {
  return (
    <PageShell className="flex flex-1 flex-col">
      <LegalPage doc={TERMS_DOC} />
    </PageShell>
  );
}
