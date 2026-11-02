import { ModeSelectScreen } from "@/components/game/mode-select-screen";

export const metadata = {
  title: "GAME MODES — LUNAR LANDER",
};

export default function GamePage() {
  return (
    <main id="main-content" tabIndex={-1} className="flex-1">
      <ModeSelectScreen />
    </main>
  );
}
