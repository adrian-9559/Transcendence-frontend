import {
  achievements,
  tiersUnlocked,
} from "@/data/achievements";
import { DeleteAccountButton } from "@/components/delete-account-button";
import { RecentAchievements } from "@/components/recent-achievements";
import { ProfileEditor } from "@/components/profile-editor";
import { requireUser } from "@/lib/dal";
import { getAchievements } from "@/lib/achievements";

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
 * Los datos de partida siguen siendo de mentira —vuelos, récords,
 * aterrizajes— porque el módulo del juego todavía no existe. Lo que sí
 * es real es la identidad: nombre, correo e identificador vienen de la
 * sesión. Los logros van aparte: el catálogo lo manda la tabla
 * `achievements` del backend y el progreso `GET /api/achievements`;
 * mientras esa ruta no exista se pinta la copia local con el progreso
 * a cero Y se dice —un cero sin explicar sería indistinguible de «no
 * has conseguido nada»—. Ver `src/lib/achievements.ts` y
 * `docs/LOGROS.md`.
 */

export const metadata = {
  title: "PROFILE — LUNAR LANDER",
};

const stats = [
  { label: "FLIGHTS", value: "047" },
  { label: "LANDINGS", value: "031" },
  { label: "CRASHES", value: "016" },
  { label: "BEST SCORE", value: "01240" },
  { label: "FLIGHT TIME", value: "18:42" },
  { label: "FUEL LEFT AVG", value: "23%" },
];

const runs = [
  { mode: "ENDLESS", score: "01240", result: "LANDED", time: "2:18" },
  { mode: "TIME ATTACK", score: "00890", result: "LANDED", time: "0:47" },
  { mode: "ENDLESS", score: "00310", result: "CRASHED", time: "1:02" },
  { mode: "ENDLESS", score: "00975", result: "LANDED", time: "3:41" },
];

// Mismo template en la cabecera y en cada fila: es lo que garantiza que las
// columnas caigan unas bajo otras en lugar de repartirse con justify-between.
const runGrid =
  "grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)] items-center gap-x-4";

const runColumns = [
  { label: "MODE", align: "left" },
  { label: "SCORE", align: "right" },
  { label: "TIME", align: "right" },
  { label: "RESULT", align: "right" },
] as const;

export default async function ProfilePage() {
  const user = await requireUser();
  const progress = await getAchievements();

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
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14">
      {/* La cabecera es un panel de lecturas, no un héroe: quién eres
          (con su edición y su salida) y dónde estás. La sesión ya no
          tiene zona propia; salir vive junto a EDITAR y borrar al
          fondo, cada uno donde un clic equivocado duele menos. */}
      <section className="wire glow-ring p-6 sm:p-8">
        <div className="profile-card flex flex-col gap-6 lg:flex-row">
          {/* La ficha de identidad con su edición dentro: en reposo es
              avatar, nombre, correo e ID; EDIT PROFILE abre el modo
              edición en el mismo sitio. Ver `profile-editor.tsx`. */}
          <ProfileEditor user={user} />

          <div className="profile-side border-t border-vector-line pt-6 lg:border-t-0 lg:border-l lg:py-0 lg:pl-6">
            <p className="hud text-vector-dim">RANK</p>
            <p className="glow-text tracking-title mt-1 text-3xl leading-none">
              0142
            </p>
            <p className="hud mt-3 text-vector-mid">TOP 12%</p>
          </div>
        </div>
      </section>

      <section className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="wire p-5">
            <p className="hud text-vector-dim">{stat.label}</p>
            <p className="glow-text tracking-title mt-2 text-2xl leading-none tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      <section className="mt-4 wire p-5 sm:p-6">
        <div className="mb-5 flex items-baseline justify-between border-b border-vector-line pb-3">
          <h2 className="hud text-vector">RECENT RUNS</h2>
          <span className="hud text-vector-mid">LAST 4</span>
        </div>
        <div className={`${runGrid} hud hud-label border-b border-vector-line pb-3`}>
          {runColumns.map((column) => (
            <span
              key={column.label}
              className={column.align === "right" ? "text-right" : "text-left"}
            >
              {column.label}
            </span>
          ))}
        </div>

        <ul className="divide-y divide-vector-line">
          {runs.map((run) => (
            <li key={`${run.mode}-${run.time}`} className={`${runGrid} py-3`}>
              <span className="hud truncate text-vector">{run.mode}</span>
              <span className="hud text-right text-vector-dim tabular-nums">
                {run.score}
              </span>
              <span className="hud text-right text-vector-mid tabular-nums">
                {run.time}
              </span>
              <span
                className={`hud text-right ${
                  run.result === "LANDED" ? "glow-text" : "text-vector-mid"
                }`}
              >
                {run.result}
              </span>
            </li>
          ))}
        </ul>
      </section>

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
        <div className="mb-5 flex items-baseline justify-between border-b border-vector-line pb-3">
          <h2 className="hud text-vector">ACHIEVEMENTS</h2>
          <span className="hud text-vector-mid">
            {String(unlockedTiers).padStart(2, "0")} /{" "}
            {String(totalTiers).padStart(2, "0")} UNLOCKED
          </span>
        </div>

        <div className="mb-6 h-px w-full bg-vector-line">
          <div
            className="h-px bg-neon shadow-[0_0_8px_var(--glow-strong)]"
            style={{ width: `${(unlockedTiers / totalTiers) * 100}%` }}
          />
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
              ? "THE BACKEND HAS NO ACHIEVEMENTS ROUTE YET — EVERY TIER READS ZERO UNTIL IT LANDS (docs/LOGROS.md)"
              : progress.status === "no-catalog"
                ? "THE ROUTE ANSWERED WITHOUT A CATALOG — SHOWING THE LOCAL COPY (docs/LOGROS.md §4)"
                : `THE ACHIEVEMENTS ROUTE IS NOT ANSWERING (${progress.detail}) — SHOWING NO PROGRESS FOR NOW`}
          </p>
        )}

        <RecentAchievements rows={rows} />
      </section>

      {/* Solo borrar, al fondo: salir vive arriba junto a EDITAR. La
          zona de peligro pide confirmación en dos pasos. */}
      <section className="mt-4 border border-alert/60 p-5 sm:p-6">
        <div className="mb-3 flex items-baseline justify-between border-b border-alert/40 pb-3">
          <h2 className="hud text-alert">DELETE ACCOUNT</h2>
          <span className="hud text-vector-mid">NO UNDO</span>
        </div>
        <DeleteAccountButton />
      </section>

      <p className="hud mt-10 text-vector-mid">
        STATS AND RUNS ARE PLACEHOLDER — REPLACED BY PLAYER DATA ONCE THE
        GAME MODULE LANDS
      </p>
    </main>
  );
}
