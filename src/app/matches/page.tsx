import { MatchHistorySection } from "@/components/profile/match-history";
import { requireUser } from "@/lib/dal";
import { getMatchHistory } from "@/lib/matches";
import { MATCH_PAGE_SIZE } from "@/lib/match-page-size";
import { PageShell } from "@/components/layout/page-shell";
import { ProfileSubpageTitle } from "@/components/profile/profile-subpage-title";
import { serverLocale, serverT } from "@/lib/i18n-server";

/**
 * Todas tus partidas, con la misma forma que `/achievements`: título,
 * barra de contadores y debajo la lista, aquí por páginas de 15. El
 * perfil enseña las 5 últimas y trae aquí con VIEW ALL. Ruta privada
 * como los logros (`proxy.ts` y `auth-provider.tsx`).
 */

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("nav.page.matches")} — LUNAR LANDER`,
  };
}

export default async function MatchesPage() {
  await requireUser();
  const initial = await getMatchHistory(MATCH_PAGE_SIZE.full);

  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <ProfileSubpageTitle titleKey="nav.page.matches" />
      <MatchHistorySection variant="full" initial={initial} />
    </PageShell>
  );
}
