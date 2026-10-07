import { ModeSelectScreen } from "@/components/mode-select-screen";

export const metadata = {
  title: "GAME MODES — LUNAR LANDER",
};

export default function GamePage() {
  return (
    <main className="flex-1">
      <ModeSelectScreen />
    </main>
  );
}
