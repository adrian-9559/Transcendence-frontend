import { achievements, tiersUnlocked } from "@/data/achievements";
import { AchievementList } from "@/components/achievements/achievement-list";
import { requireUser } from "@/lib/dal";
import { getAchievements } from "@/lib/achievements";
import { PageShell } from "@/components/layout/page-shell";
import { serverLocale, serverT } from "@/lib/i18n-server";
import { ProfileSubpageTitle } from "@/components/profile/profile-subpage-title";

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("nav.page.achievements")} — LUNAR LANDER`,
  };
}

export default async function AchievementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const params = await searchParams;
  const userIdParam = params.userId;
  const userId = typeof userIdParam === "string" ? userIdParam : undefined;
  const t = serverT(await serverLocale());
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
      <ProfileSubpageTitle titleKey="nav.page.achievements" />
      {progress.status === "ok" && progress.pilot && (
        <p className="hud mb-6 break-words text-xs leading-relaxed tracking-widest text-vector-mid">
          {t("ach.ofPilot", {
            name: (progress.pilot.name ?? t("ach.pilotFallback")).toUpperCase(),
          })}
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
            ? t("ach.backendMissing")
            : progress.status === "no-catalog"
              ? t("ach.noCatalog")
              : t("ach.notAnswering", { detail: progress.detail })}
        </p>
      )}

      <AchievementList rows={rows} />
    </PageShell>
  );
}
