import Link from "next/link";
import { MatchHistorySection } from "@/components/profile/match-history";
import { MATCH_PAGE_SIZE } from "@/lib/match-page-size";
import { getMatchHistory } from "@/lib/matches";
import { requireUser } from "@/lib/dal";
import { PageShell } from "@/components/layout/page-shell";

/**
 * Todas tus partidas, por páginas. El perfil solo enseña las 5 últimas
 * y trae aquí con VIEW ALL. Va debajo de `/profile` para que el dock
 * siga marcando YOU y la ruta sea privada como el perfil (proxy y
 * `auth-provider` cubren las subrutas de `/profile`).
 */

export const metadata = {
  title: "MATCHES — LUNAR LANDER",
};

export default async function MatchesPage() {
  await requireUser();
  const initial = await getMatchHistory(MATCH_PAGE_SIZE.full);

  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <Link
        href="/profile"
        className="hud-chip mb-3 inline-flex min-h-11 items-center text-vector-dim transition-colors hover:text-neon"
      >
        ← PROFILE
      </Link>
      <h1 className="hud mb-4 text-vector !text-[1.5rem] sm:!text-[1.85rem]">MATCHES</h1>
      <MatchHistorySection variant="full" initial={initial} />
    </PageShell>
  );
}
