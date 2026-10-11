import { signOutAction } from "@/app/actions/auth";
import { PilotAvatar } from "@/components/pilot-avatar";
import { achievements } from "@/data/achievements";
import { requireUser } from "@/lib/dal";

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
 * sesión.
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

/** El identificador del backend es un UUID: se agrupa para que se lea. */
function prettyId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 4)}…${id.slice(-4)}` : id;
}

export default async function ProfilePage() {
  const user = await requireUser();
  /* El backend guarda el nombre en los metadatos de registro, así que
     puede venir `null` —una cuenta dada de alta antes de que el campo
     existiera— y no es un fallo de la API: es una identidad sin nombre.
     En ese caso el titular cae al correo, que siempre está. `PILOT` es
     el último recurso, para cuando tampoco hay correo. */
  const title = user.name || user.email || "PILOT";
  const unlocked = achievements.filter((item) => item.unlocked).length;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14">
      {/* La cabecera es un panel de lecturas, no un héroe: tres zonas
          separadas por filetes —quién eres, dónde estás, y con qué
          sesión has entrado—. Cerrar sesión vive en la tercera porque
          es lo que esa lectura dice: al final de la ficha, suelta
          después de la tabla, un botón que deshace tu sesión no
          parecía de esta pantalla. */}
      <section className="wire glow-ring p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row">
          <div className="flex items-center gap-6 lg:min-w-0 lg:flex-1">
            {/* El avatar es el ojo que ese piloto eligió en /settings, no
                un emblema: el círculo con el logo era la misma marca para
                todo el mundo y no identificaba a nadie. */}
            <PilotAvatar size={80} />

            {/* Quién eres se lee de arriba abajo: el nombre que elegiste
                al darte de alta es el titular, el correo va debajo porque
                es con lo que entras y no con lo que te llamas, y el ID es
                el dato duro. */}
            <div className="min-w-0 space-y-2">
              <h1 className="tracking-title truncate text-2xl leading-none text-neon">
                {title}
              </h1>
              {/* El correo solo se repite cuando el titular es otra cosa:
                 si no hay nombre, el título ya es el correo y ponerlo
                 debajo sería la misma línea dos veces. */}
              {user.name && user.email && (
                <p className="hud truncate text-vector">{user.email}</p>
              )}
              <p className="hud text-vector-mid">ID {prettyId(user.id)}</p>
            </div>
          </div>

          <div className="border-t border-vector-line pt-6 lg:border-t-0 lg:border-l lg:py-0 lg:pl-6">
            <p className="hud text-vector-dim">RANK</p>
            <p className="glow-text tracking-title mt-1 text-3xl leading-none">
              0142
            </p>
            <p className="hud mt-3 text-vector-mid">TOP 12%</p>
          </div>

          {/* Cerrar sesión es un `action`, no un manejador de clic: la
              cookie es `httpOnly`, así que no hay nada que borrar desde
              el navegador. El token también muere aquí, en el servidor,
              que es el único sitio donde se puede tocar.

              Contorno flojo y acento solo al pasar por encima, como el
              resto de controles secundarios —RESET DEFAULTS en
              /settings—: salir es una acción de la cuenta, no un
              botón de juego, y no tiene por qué gritar más que los
              datos de alrededor. */}
          <div className="border-t border-vector-line pt-6 lg:border-t-0 lg:border-l lg:py-0 lg:pl-6">
            <p className="hud text-vector-dim">SESSION</p>
            <p className="hud text-vector-mid mt-1">SIGNED IN</p>

            <form action={signOutAction} className="mt-4">
              <button
                type="submit"
                className="hud w-full cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon lg:w-auto"
              >
                SIGN OUT
              </button>
            </form>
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

      {/* Los logros viven aquí y no en una sección propia: son datos del
          piloto, igual que las estadísticas y las runs. El ancla existe
          para que `/achievements` —que redirige aquí— aterrice en el
          sitio correcto, con margen para la cabecera fija. */}
      <section id="achievements" className="mt-4 scroll-mt-24 wire p-5 sm:p-6">
        <div className="mb-5 flex items-baseline justify-between border-b border-vector-line pb-3">
          <h2 className="hud text-vector">ACHIEVEMENTS</h2>
          <span className="hud text-vector-mid">
            {String(unlocked).padStart(2, "0")} /{" "}
            {String(achievements.length).padStart(2, "0")} UNLOCKED
          </span>
        </div>

        <div className="mb-6 h-px w-full bg-vector-line">
          <div
            className="h-px bg-neon shadow-[0_0_8px_var(--glow-strong)]"
            style={{ width: `${(unlocked / achievements.length) * 100}%` }}
          />
        </div>

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {achievements.map((item) => (
            <li
              key={item.code}
              className={`wire flex flex-col gap-4 p-5 transition-colors ${
                item.unlocked
                  ? "hover:border-neon/50"
                  : "opacity-40 hover:opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <span className="hud text-vector-mid">{item.code}</span>
                <span
                  className={`hud ${item.unlocked ? "glow-text" : "text-vector-mid"}`}
                >
                  {item.unlocked ? "UNLOCKED" : "LOCKED"}
                </span>
              </div>
              <h3
                className={`tracking-title text-lg leading-none ${
                  item.unlocked ? "text-neon" : "text-vector"
                }`}
              >
                {item.title}
              </h3>
              <p className="hud text-[0.8125rem] leading-relaxed text-vector-dim">
                {item.description}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <p className="hud mt-10 text-vector-mid">
        PLACEHOLDER DATA — REPLACED BY PLAYER DATA ONCE THE MODULE LANDS
      </p>
    </main>
  );
}