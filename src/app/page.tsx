import { GameHero } from "@/components/game/game-hero";

export default function Home() {
  return (
    <main id="main-content" tabIndex={-1} className="flex-1">
      <GameHero />
    </main>
  );
}
