import { SettingsPanel } from "@/components/settings-panel";

export const metadata = {
  title: "SETTINGS — LUNAR LANDER",
  description:
    "Configure the neon accent color and motion preferences for the vector edition.",
};

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
      <div className="mb-8 flex items-baseline justify-between border-b border-vector-line pb-3">
        <h1 className="hud glow-text">SETTINGS</h1>
        <span className="hud text-vector-mid">LOCAL</span>
      </div>

      <SettingsPanel />
    </main>
  );
}
