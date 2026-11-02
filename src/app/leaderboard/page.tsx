import { Leaderboard } from "@/components/leaderboard/leaderboard";
import { PagePanel, PageShell } from "@/components/layout/page-shell";

export const metadata = {
  title: "RANKING — LUNAR LANDER",
};

export default function LeaderboardPage() {
  return (
    <PageShell>
      <PagePanel>
        <div className="mb-6 flex items-baseline justify-between">
          <h1 className="hud text-neon !text-[1.35rem] sm:!text-[1.65rem]">RANKING</h1>
        <span className="hud text-vector-mid">GLOBAL</span>
        </div>

        <Leaderboard />

        <p className="hud mt-10 text-vector-mid">
          PLACEHOLDER DATA — REPLACED BY SCORES ONCE THE MODULE LANDS
        </p>
      </PagePanel>
    </PageShell>
  );
}
