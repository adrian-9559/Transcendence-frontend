import { achievements, tiersUnlocked } from "@/data/achievements";
import { AchievementList } from "@/components/achievements/achievement-list";
import { requireUser } from "@/lib/dal";
import { getAchievements } from "@/lib/achievements";
import { PageShell } from "@/components/layout/page-shell";
import { ProfileSubpageTitle } from "@/components/profile/profile-subpage-title";

export const metadata = {
  title: "ACHIEVEMENTS — LUNAR LANDER",
};

export default async function AchievementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const params = await searchParams;
  const userIdParam = params.userId;
  const userId = typeof userIdParam === "string" ? userIdParam : undefined;
  const progress = await getAchievements(userId);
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
      <ProfileSubpageTitle>ACHIEVEMENTS</ProfileSubpageTitle>
      {progress.status === "ok" && progress.pilot && (
        <p className="hud mb-6 break-words text-xs leading-relaxed tracking-widest text-vector-mid">
          LOGROS DE {(progress.pilot.name ?? "UN PILOTO").toUpperCase()}
        </p>
      )}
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
    </PageShell>
  );
}
