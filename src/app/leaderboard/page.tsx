import { Leaderboard } from "@/components/leaderboard/leaderboard";
import { PageShell } from "@/components/layout/page-shell";

export const metadata = {
  title: "RANKING — LUNAR LANDER",
};

export default function LeaderboardPage() {
  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <Leaderboard />
    </PageShell>
  );
}
