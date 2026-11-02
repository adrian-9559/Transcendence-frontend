import { achievements, tiersUnlocked } from "@/data/achievements";
import { AchievementList } from "@/components/achievements/achievement-list";
import { requireUser } from "@/lib/dal";
import { getAchievements } from "@/lib/achievements";
import { PagePanel, PageShell } from "@/components/layout/page-shell";

export const metadata = {
  title: "ACHIEVEMENTS — LUNAR LANDER",
};

export default async function AchievementsPage() {
  await requireUser();
  const progress = await getAchievements();
  const source =
    progress.status === "ok"
      ? progress.rows
      : achievements.map((achievement) => ({ ...achievement, value: 0 }));

  const rows = source.map((item) => ({
    ...item,
    unlocked: tiersUnlocked(item, item.value),
    top: item.tiers[item.tiers.length - 1],
  }));

  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <h1 className="hud mb-4 text-neon !text-[1.35rem] sm:!text-[1.65rem]">
        ACHIEVEMENTS
      </h1>
      <PagePanel className="sm:p-7">
        {progress.status !== "ok" && (
          <p
            className={`hud mb-6 break-words border-l-2 pl-3 text-xs leading-relaxed sm:text-[0.8125rem] ${
              progress.status === "down"
                ? "border-vector-line text-vector-mid"
                : "border-alert/60 text-alert"
            }`}
          >
            {progress.status === "missing"
              ? "THE BACKEND HAS NO ACHIEVEMENTS ROUTE YET — EVERY TIER READS ZERO UNTIL IT LANDS (docs/LOGROS.md)"
              : progress.status === "no-catalog"
                ? "THE ROUTE ANSWERED WITHOUT A CATALOG — SHOWING THE LOCAL COPY (docs/LOGROS.md §4)"
                : `THE ACHIEVEMENTS ROUTE IS NOT ANSWERING (${progress.detail}) — SHOWING NO PROGRESS FOR NOW`}
          </p>
        )}

        <AchievementList rows={rows} />
      </PagePanel>
    </PageShell>
  );
}
