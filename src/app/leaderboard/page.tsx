import { Leaderboard } from "@/components/leaderboard/leaderboard";
import { PageShell } from "@/components/layout/page-shell";
import { serverLocale, serverT } from "@/lib/i18n-server";

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("nav.page.ranking")} — LUNAR LANDER`,
  };
}

export default function LeaderboardPage() {
  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <Leaderboard />
    </PageShell>
  );
}
