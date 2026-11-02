import { SettingsPanel } from "@/components/settings/settings-panel";
import { PageShell } from "@/components/layout/page-shell";

export const metadata = {
  title: "SETTINGS — LUNAR LANDER",
  description:
    "Configure the touch of color and motion preferences for the vector edition.",
};

export default function SettingsPage() {
  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <h1 className="hud mb-4 text-vector !text-[1.35rem] sm:!text-[1.65rem]">
        SETTINGS
      </h1>
      <SettingsPanel />
    </PageShell>
  );
}
