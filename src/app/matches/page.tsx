import { MatchHistorySection } from "@/components/profile/match-history";
import { requireUser } from "@/lib/dal";
import { getMatchHistory } from "@/lib/matches";
import { MATCH_PAGE_SIZE } from "@/lib/match-page-size";
import { PageShell } from "@/components/layout/page-shell";

/**
 * Todas tus partidas, con la misma forma que `/achievements`: título,
 * barra de contadores y debajo la lista, aquí por páginas de 15. El
 * perfil enseña las 5 últimas y trae aquí con VIEW ALL. Ruta privada
 * como los logros (`proxy.ts` y `auth-provider.tsx`).
 */

export const metadata = {
  title: "MATCHES — LUNAR LANDER",
};

export default async function MatchesPage() {
  await requireUser();
  const initial = await getMatchHistory(MATCH_PAGE_SIZE.full);

  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <h1 className="hud mb-4 text-vector !text-[1.5rem] sm:!text-[1.85rem]">
        MATCHES
      </h1>
      <MatchHistorySection variant="full" initial={initial} />
    </PageShell>
  );
}
