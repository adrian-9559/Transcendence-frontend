import { Leaderboard } from "@/components/leaderboard";

export const metadata = {
  title: "LEADERBOARD — LUNAR LANDER",
};

export default function LeaderboardPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-6 pb-10 sm:px-8 sm:pt-8 sm:pb-14">
      <div className="mb-8 flex items-baseline justify-between border-b border-vector-line pb-3">
        <h1 className="hud glow-text">LEADERBOARD</h1>
        <span className="hud text-vector-mid">GLOBAL</span>
      </div>

      <Leaderboard />

      <p className="hud mt-10 text-vector-mid">
        PLACEHOLDER DATA — REPLACED BY SCORES ONCE THE MODULE LANDS
      </p>
    </main>
  );
}
