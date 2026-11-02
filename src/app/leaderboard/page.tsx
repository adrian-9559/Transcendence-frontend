import { Leaderboard } from "@/components/leaderboard/leaderboard";

export const metadata = {
  title: "RANKING — LUNAR LANDER",
};

export default function LeaderboardPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14">
      <div className="wire bg-void p-4 sm:p-6">
        <div className="mb-6 flex items-baseline justify-between">
          <h1 className="hud text-neon !text-[1.35rem] sm:!text-[1.65rem]">
            RANKING
          </h1>
          <span className="hud text-vector-mid">GLOBAL</span>
        </div>
        <Leaderboard />
      </div>

      <p className="hud mt-10 text-vector-mid">
        PLACEHOLDER DATA — REPLACED BY SCORES ONCE THE MODULE LANDS
      </p>
    </main>
  );
}
