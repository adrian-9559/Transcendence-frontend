import { Leaderboard } from "@/components/leaderboard/leaderboard";

export const metadata = {
  title: "RANKING — LUNAR LANDER",
};

export default function LeaderboardPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-5 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14">
      <div className="mb-8 flex items-baseline justify-between border-b border-vector-line pb-3">
          <h1 className="hud glow-text">RANKING</h1>
        <span className="hud text-vector-mid">GLOBAL</span>
      </div>

      <Leaderboard />

      <p className="hud mt-10 text-vector-mid">
        PLACEHOLDER DATA — REPLACED BY SCORES ONCE THE MODULE LANDS
      </p>
    </main>
  );
}
