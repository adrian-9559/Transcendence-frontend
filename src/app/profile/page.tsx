import { SignOutButton } from "@/components/sign-out-button";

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

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
      <section className="wire glow-ring flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8">
        <div className="flex items-center gap-6">
          <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
              <circle
                cx="40"
                cy="40"
                r="38"
                fill="none"
                stroke="var(--color-neon)"
                strokeWidth="2"
                className="glow-drop"
              />
              <path
                d="M28 52 L40 26 L52 52 M33 44 H47"
                fill="none"
                stroke="var(--color-neon)"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          </div>
          <div className="space-y-2">
            <h1 className="tracking-title text-2xl leading-none text-neon">
              PILOT_001
            </h1>
            <p className="hud text-vector-dim">GUEST SESSION</p>
            <p className="hud text-vector-mid">ID 000A-7F2C</p>
            {/* El botón se queda en la columna de la identidad, que es
                donde vive la sesión: cerrar sesión y el nombre del
                piloto son la misma cosa, y separarlos por el ancho de
                la ficha los convierte en dos cosas distintas. */}
            <SignOutButton />
          </div>
        </div>

        <div className="text-right">
          <p className="hud text-vector-dim">RANK</p>
          <p className="glow-text tracking-title mt-1 text-3xl leading-none">
            0142
          </p>
          <p className="hud mt-3 text-vector-mid">TOP 12%</p>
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

      <p className="hud mt-10 text-vector-mid">
        PLACEHOLDER DATA — REPLACED BY PLAYER DATA ONCE THE MODULE LANDS
      </p>
    </main>
  );
}
