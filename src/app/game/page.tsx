import { ModeSelectScreen } from "@/components/game/mode-select-screen";
import { serverLocale, serverT } from "@/lib/i18n-server";

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("meta.gameModes")} — LUNAR LANDER`,
  };
}

export default function GamePage() {
  return (
    <main id="main-content" tabIndex={-1} className="flex-1">
      <ModeSelectScreen />
    </main>
  );
}
