const PROPOSALS = [
  {
    href: "/lab/hangar",
    name: "A · HANGAR",
    bet: "La nave es el sujeto y los modos son el raíl",
    wins: "Si llegas sabiendo qué quieres jugar. 1 clic para volar.",
    costs: "Con 4+ modos el raíl se vuelvertlín. El chat queda en la periferia.",
    stretch: "Stretch: 2–4 modos, sin casi social",
  },
  {
    href: "/lab/cockpit",
    name: "B · COCKPIT",
    bet: "Modos, ranking y chat como pares, todo a la vista",
    wins: "Si el chat y el ranking importan tanto como volar. Aguanta 6 modos.",
    costs: "Más denso y menos cinematográfico. En móvil tiene que apilarse.",
    stretch: "Stretch: 4–6 modos, social primero",
  },
  {
    href: "/lab/shelf",
    name: "C · SHELF",
    bet: "El lanzador mínimo: un panel por modo, sin teatro",
    wins: "Si te gustó el SPLIT y era el LAYOUT lo que te gustaba.",
    costs: "Es una pantalla de dos modos por construcción: el tercero no cabe.",
    stretch: "Stretch: exactamente 2 modos",
  },
];

export const metadata = { title: "LAB — proposals de home" };

export default function LabIndex() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-12 sm:px-8 sm:py-16">
      <h1 className="tracking-title glow-text text-[clamp(1.5rem,4vw,2.5rem)] leading-none">
        PROPUESTAS DE HOME
      </h1>
      <p className="hud mt-4 max-w-[62ch] leading-relaxed text-vector-mid">
        Tres pantallas de prueba con datos inventados. Mismo lenguaje
        visual, misma nave, mismo dock: lo único que cambia entre las
        tres es la ESTRUCTURA, que es lo que hay que decidir. Ninguna
        toca la home real.
      </p>

      <ul className="mt-10 flex flex-col gap-3">
        {PROPOSALS.map((p) => (
          <li key={p.href}>
            <a href={p.href} className="lab-card">
              <div className="flex items-baseline justify-between gap-4">
                <span className="hud glow-text">{p.name}</span>
                <span className="hud text-vector-off">{p.stretch}</span>
              </div>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-vector">
                {p.bet}
              </p>
              <p className="hud mt-3 leading-relaxed text-vector-mid">
                {p.wins}
              </p>
              <p className="hud mt-1 leading-relaxed text-vector-off">
                {p.costs}
              </p>
            </a>
          </li>
        ))}
      </ul>

      <p className="hud mt-10 max-w-[62ch] leading-relaxed text-vector-off">
        La diferencia que más pesa entre las tres no es estética: es
        si el chat es parte de la home o una página aparte. B da por
        hecho que lo es.
      </p>
    </main>
  );
}
