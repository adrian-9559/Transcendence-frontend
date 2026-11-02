import { SettingsPanel } from "@/components/settings/settings-panel";
import { PagePanel, PageShell } from "@/components/layout/page-shell";

export const metadata = {
  title: "SETTINGS — LUNAR LANDER",
  description:
    "Configure the touch of color and motion preferences for the vector edition.",
};

export default function SettingsPage() {
  return (
    <PageShell>
      <PagePanel>
        <h1 className="hud mb-6 text-neon !text-[1.35rem] sm:!text-[1.65rem]">
          SETTINGS
        </h1>
        <SettingsPanel />
      </PagePanel>
    </PageShell>
  );
}
