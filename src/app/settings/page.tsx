import { SettingsPanel } from "@/components/settings/settings-panel";
import { PageShell } from "@/components/layout/page-shell";
import { serverLocale, serverT } from "@/lib/i18n-server";

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("nav.page.settings")} — LUNAR LANDER`,
    description: t("meta.settings.description"),
  };
}

export default async function SettingsPage() {
  const t = serverT(await serverLocale());
  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <h1 className="hud mb-4 text-vector !text-[1.5rem] sm:!text-[1.85rem]">
        {t("nav.page.settings")}
      </h1>
      <SettingsPanel />
    </PageShell>
  );
}
