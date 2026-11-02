import { achievements, tiersUnlocked } from "@/data/achievements";
import { AchievementList } from "@/components/achievements/achievement-list";
import { requireUser } from "@/lib/dal";
import { getAchievements } from "@/lib/achievements";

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
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14">
      <section className="wire p-4 sm:p-7">
        <div className="mb-6 border-b border-vector-line pb-4">
          <div>
            <p className="hud-chip text-neon">PILOT RECORD</p>
            <h1 className="hud mt-2 text-3xl leading-tight text-neon sm:text-4xl">ACHIEVEMENTS UNLOCKED</h1>
            <p className="hud mt-2 text-sm text-vector-dim">EVERY GOAL, LEVEL, AND UNLOCK IN ONE PLACE.</p>
          </div>
        </div>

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
      </section>
    </main>
  );
}
