import {
  achievements,
  tiersUnlocked,
} from "@/data/achievements";
import { PilotAvatar } from "@/components/profile/pilot-avatar";
import { signOutAction } from "@/app/actions/auth";

import Link from "next/link";
import { RecentAchievements } from "@/components/achievements/recent-achievements";
import { MatchHistorySection } from "@/components/profile/match-history";
import { MATCH_PAGE_SIZE } from "@/lib/match-page-size";
import { getMatchHistory } from "@/lib/matches";
import { requireUser } from "@/lib/dal";
import { getAchievements } from "@/lib/achievements";
import { serverLocale, serverT } from "@/lib/i18n-server";
import { PagePanel, PageShell } from "@/components/layout/page-shell";

/**
 * La pantalla del piloto.
 *
 * Ruta privada, y la protección va aquí, en la página, con `requireUser`.
 * El proxy también la cierra, pero eso es una comprobación de
 * navegación: obliga a que quien no tiene sesión se desvíe antes de
 * pintarse, y nada más. La comprobación que de verdad manda sobre qué
 * datos se leen es esta, contra el backend. Va en la página y no en un
 * layout porque un layout no se vuelve a renderizar al navegar:
 * protegida ahí, dejaría de aplicarse en el siguiente clic.
 *
 * La identidad (nombre, nivel) viene de la sesión. Debajo, MATCHES:
 * el historial real de partidas con el HIGH SCORE (ver
 * `components/profile/match-history.tsx`). Los logros van aparte: el catálogo lo manda la tabla
 * `achievements` del backend y el progreso `GET /api/achievements`;
 * mientras esa ruta no exista se pinta la copia local con el progreso
 * a cero Y se dice —un cero sin explicar sería indistinguible de «no
 * has conseguido nada»—. Ver `src/lib/achievements.ts` y
 * `docs/LOGROS.md`.
 */

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("nav.page.profile")} — LUNAR LANDER`,
  };
}

export default async function ProfilePage() {
  const t = serverT(await serverLocale());
  const user = await requireUser();
  const [progress, matchHistory] = await Promise.all([
    getAchievements(),
    getMatchHistory(MATCH_PAGE_SIZE.summary),
  ]);

  // Lo que manda es el catálogo del backend con su progreso. Sin la
  // ruta —o si no responde— se pinta la copia local entera con el
  // valor a 0: «nadie ha medido nada todavía», que es distinto de «el
  // jugador no ha conseguido nada», y por eso la sección lo avisa.
  const source =
    progress.status === "ok"
      ? progress.rows
      : achievements.map((achievement) => ({ ...achievement, value: 0 }));

  const rows = source.map((item) => ({
    ...item,
    unlocked: tiersUnlocked(item, item.value),
    top: item.tiers[item.tiers.length - 1],
  }));

  const unlockedTiers = rows.reduce((sum, row) => sum + row.unlocked, 0);
  const totalTiers = rows.reduce((sum, row) => sum + row.tiers.length, 0);

  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <h1 className="hud mb-4 text-vector !text-[1.5rem] sm:!text-[1.85rem]">
        {t("nav.page.profile")}
      </h1>
      {/* La cabecera es un panel de lecturas, no un héroe: quién eres
          (con su edición y su salida) y dónde estás. La sesión ya no
          tiene zona propia; salir vive junto a EDITAR y borrar al
          fondo, cada uno donde un clic equivocado duele menos. */}
      <PagePanel compact className="border-b-0">
        <div className="profile-card flex flex-col gap-6 lg:flex-row">
          {/* La ficha de identidad con su edición dentro: en reposo es
              avatar, nombre, correo e ID; EDIT PROFILE abre el modo
              edición en el mismo sitio. Ver `profile-editor.tsx`. */}
          <div className="flex w-full flex-wrap items-center justify-between gap-6">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatarUrl}
                alt=""
                width={80}
                height={80}
                className="shrink-0 border border-vector-line object-cover"
                style={{ width: 80, height: 80 }}
              />
            ) : (
              <PilotAvatar size={80} />
            )}

            <div className="min-w-0 flex-1 space-y-2">
              <h1 className="pixel-case truncate text-base leading-relaxed text-vector sm:text-lg">
                {user.name || user.email || t("profile.pilot")}
              </h1>
              <p className="hud mt-1 text-vector-mid">
                {t("profile.level", {
                  n: user.level != null ? String(user.level).padStart(2, "0") : "01",
                })}
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Link
                href="/profile/edit"
                className="hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
              >
                {t("profile.editProfile")}
              </Link>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
                >
                  {t("profile.signOut")}
                </button>
              </form>
            </div>
          </div>
        </div>
      </PagePanel>

      <MatchHistorySection variant="summary" initial={matchHistory} />

      {/* El perfil conserva un resumen reciente; la cuadrícula completa
          vive en `/achievements`. El ancla deja accesible el resumen con
          margen para la cabecera fija.

          El catálogo y el progreso los manda
          `GET /api/achievements`. Si la ruta no existe todavía, se
          pinta la copia local y la barra y las tarjetas quedan a cero
          Y se dice: un cero sin explicar es indistinguible de «no has
          conseguido nada», y esa mentira es justo la que hay que
          evitar en una pantalla de logros. */}
      <section id="achievements" className="mt-4 scroll-mt-24 wire p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-vector-line pb-3">
          <h2 className="hud text-vector">{t("nav.page.achievements")}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <span className="hud text-vector-mid">
              {String(unlockedTiers).padStart(2, "0")} /{" "}
              {t("profile.unlocked", { n: String(totalTiers).padStart(2, "0") })}
            </span>
            <Link
              href="/achievements"
              className="hud-chip inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap border border-vector-mid px-4 text-vector transition hover:border-neon hover:text-neon"
            >
              {t("profile.viewAll")}
            </Link>
          </div>
        </div>

        {progress.status !== "ok" && (
          <p
            className={`hud mb-6 border-l-2 pl-3 text-[0.8125rem] leading-relaxed ${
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

        <RecentAchievements rows={rows} />
      </section>

    </PageShell>
  );
}
