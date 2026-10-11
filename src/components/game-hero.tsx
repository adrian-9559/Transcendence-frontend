"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { modes } from "@/data/modes";
import { themes } from "@/data/themes";
import { useAuth } from "@/components/auth-provider";
import { BootSequence } from "./boot-sequence";
import { Watcher } from "./eye-tracker";
import { Lander, Ridge, Stars } from "./vector-scene";

/* ══ game hero ════════════════════════════════════════════════
    Pantalla completa: el fondo es el espacio (estrellas, cresta y
    naves flotando) y el contenido va CENTRADO en una sola columna —
    titular, píldora de contador orbitada por la multitud, y CTAs
    apilados. La estética (tokens neón, escena vectorial,
    tipografía) es la misma de siempre.

    Antes de eso, el arranque: `BootSequence` cubre la página hasta
    contar a cien, y el menú entra al disolverse. Una vez por pestaña
    —volver aquí dentro de la misma sesión no lo repite— y nunca sin
    movimiento, donde el menú sale directo.

    CTAs: PLAY lleva a `/game` (el selector de modos) si hay sesión
    y a `/signin` si no — tras entrar, `/signin` devuelve a `/game`.
    Debajo, jugar como invitado sin cuenta y crear una. */

/* SIMULADO hasta que haya backend: la única fuente real de la app
   es `leaderboard.ts` (10 pilotos). Cuando haya API, este es el
   punto a cablear y la multitud de abajo lo seguirá sola. */
const pilotCount = 100;

/* ── la multitud REPRESENTA la cifra, no la sustituye ─────────
   Un avatar por cada AVATARS_PER_PILOT pilotos, con tope: son
   20 personajes vivos con su propio loop de animación, así que
   la página no puede pagarlos todos. La proporción es explícita
   para que el número y el grupo sean la misma verdad — si la
   cifra baja a 10, el grupo baja a 2; si sube, el grupo crece
   hasta el tope y el resto se lee como el resto es: gente que
   no cabe en la pantalla. */
const AVATARS_PER_PILOT = 5;
const MAX_SHOWN = 20;

const shown = Math.min(
  Math.max(1, Math.round(pilotCount / AVATARS_PER_PILOT)),
  MAX_SHOWN,
);

/* Formas y miradas que la propia página ofrece en /settings, sin
   inventar nada nuevo. La mirada de cada índice se deriva con
   paso coprimo a la longitud, así no se repite en vecinos y la
   variedad está garantizada. */
const SHAPE_LIST = [
  "Ghost",
  "Circle",
  "Star",
  "Heart",
  "Cube",
  "Sun",
  "Egg",
  "Flower",
  "Diamond",
  "Pill",
  "Hexagon",
  "Hex flat",
];
const EYE_LIST = [
  "Dots",
  "Slant",
  "Stars",
  "Hearts",
  "Squares",
  "Sparkles",
  "Almonds",
  "Rings",
  "Diamonds",
];

/* Un color de cuerpo por personajillo, rotando por los acentos
   seleccionables de /settings (`src/data/themes.ts`, la misma
   fuente que pinta el panel de temas): la multitud es multicolor
   aunque el tema activo sea uno solo, y si mañana hay un octavo
   color la fila lo hereda sin tocar este archivo. Los ojos siguen
   siendo el vacío, que lee sobre cualquier cuerpo claro. */
const COLORS = themes.map((theme) => theme.neon);

/* La multitud orbita la píldora del contador: anillos elípticos a
    su alrededor (12 fuera, 8 dentro) con jitter fijo por índice —
    determinista para no romper la hidratación. */

const RINGS = [
  { count: 12, rx: 118, ry: 76, sMin: 24, sVar: 12, offset: 0.3 },
  { count: 8, rx: 92, ry: 60, sMin: 28, sVar: 12, offset: 0.9 },
];

function spotFor(i: number): { x: number; y: number; size: number; tilt: number } {
  let ring = 0;
  let k = i;
  for (let r = 0; r < RINGS.length; r++) {
    if (k < RINGS[r].count) {
      ring = r;
      break;
    }
    k -= RINGS[r].count;
    ring = r;
  }
  const cfg = RINGS[ring];
  const size = cfg.sMin + ((i * 29) % cfg.sVar);
  const tilt = ((i * 41) % 17) - 8;
  const a =
    (k / cfg.count) * Math.PI * 2 +
    cfg.offset +
    (((i * 37) % 11) - 5) * 0.02;
  const rr = 1 + (((i * 53) % 7) - 3) * 0.02;
  return {
    x: Math.cos(a) * cfg.rx * rr,
    y: Math.sin(a) * cfg.ry * rr,
    size,
    tilt,
  };
}

/* ── física de la multitud ────────────────────────────────────
    Un solo cuerpo: el ratón aparta a los personajillos al pasar
    entre ellos. Solo el CUERPO se mueve — los ojos siguen a lo suyo
    en `idle`, con sus vistazos asíncronos individuales. */

const PUSH_RADIUS = 140;
const PUSH_SHIFT = 16;

/* La marca de "ya lo vi en esta pestaña": el arranque es de apertura,
   no de cada vuelta. Envuelto en try/catch porque en navegación
   privada el almacenamiento puede no estar. */
const BOOT_SEEN_KEY = "ll.boot.seen";

function bootSeen(): boolean {
  try {
    return window.sessionStorage.getItem(BOOT_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markBootSeen(): void {
  try {
    window.sessionStorage.setItem(BOOT_SEEN_KEY, "1");
  } catch {
    // Sin almacenamiento: el arranque se verá en cada visita.
  }
}

export function GameHero() {
  /* Con sesión, PLAY va directo al selector; sin ella, primero por
     /signin, que a la vuelta deja en /game. */
  const { isSignedIn } = useAuth();
  /* El menú espera tapado a que el arranque cuente a cien. Empieza sin
     arrancar en los dos lados —servidor y cliente— para no romper la
     hidratación; el efecto de abajo es quien lo salta. */
  const [booted, setBooted] = useState(false);

  const finishBoot = useCallback(() => {
    setBooted(true);
  }, []);

  useEffect(() => {
    /* En el siguiente fotograma y no aquí: decidir el arranque es leer
       sistemas externos (el ajuste de movimiento, la marca de la
       pestaña), y el setState que lo sigue no puede ir síncrono en el
       cuerpo del efecto. */
    const id = requestAnimationFrame(() => {
      if (
        document.documentElement.dataset.motion === "reduced" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        bootSeen()
      ) {
        setBooted(true);
        return;
      }

      markBootSeen();
    });

    return () => cancelAnimationFrame(id);
  }, []);
  /* medición en la capa estática, escritura en la capa física: si
     se midiera lo que se escribe, el desplazamiento entraría en
     su propio cálculo y el muelle oscilaría. */
  const measureRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bodyRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (
      document.documentElement.dataset.motion === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let mx = -9999;
    let my = -9999;
    const onMove = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
    };
    const onLeave = () => {
      mx = -9999;
      my = -9999;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    const at = new Map<number, { x: number; y: number }>();
    let raf = 0;
    const step = () => {
      const measure = measureRefs.current;
      const bodies = bodyRefs.current;
      for (let i = 0; i < bodies.length; i++) {
        const anchor = measure[i];
        const body = bodies[i];
        if (!anchor || !body) continue;
        const r = anchor.getBoundingClientRect();
        const dx = r.left + r.width / 2 - mx;
        const dy = r.top + r.height / 2 - my;
        const d = Math.hypot(dx, dy);
        let tx = 0;
        let ty = 0;
        if (d < PUSH_RADIUS && d > 0.01) {
          const f = 1 - d / PUSH_RADIUS;
          const push = f * f * PUSH_SHIFT;
          tx = (dx / d) * push;
          ty = (dy / d) * push;
        }
        const cur = at.get(i) ?? { x: 0, y: 0 };
        cur.x += (tx - cur.x) * 0.18;
        cur.y += (ty - cur.y) * 0.18;
        if (tx === 0 && ty === 0 && Math.abs(cur.x) < 0.05 && Math.abs(cur.y) < 0.05) {
          if (body.style.translate) body.style.translate = "";
          at.delete(i);
        } else {
          body.style.translate = `${cur.x.toFixed(2)}px ${cur.y.toFixed(2)}px`;
          at.set(i, cur);
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <section
      aria-label="Lunar Lander — Vector Edition"
      className="relative isolate overflow-hidden"
    >
      {!booted && <BootSequence onDone={finishBoot} />}
      {/* escena vectorial del juego, solo fondo: estrellas, la nave
          cruzando y la cresta abajo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 text-neon-soft"
      >
        <Stars />
        <span className="absolute inset-0 bg-[radial-gradient(70%_55%_at_50%_42%,var(--glow-soft),transparent_70%)]" />
        <span className="hero-cross absolute left-0 top-[16%] block text-neon opacity-80">
          <span className="hero-lander block">
            <Lander className="h-10 w-9 sm:h-12 sm:w-11" />
          </span>
        </span>
        <Ridge
          variant="peak"
          className="absolute inset-x-0 bottom-0 h-[30%] w-full opacity-70"
        />
        <span className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-void via-void/60 to-transparent" />
      </div>

      {/* contenido centrado en una sola columna: titular, multitud
          con su píldora, y los tres caminos apilados */}
      <div className="relative z-10 mx-auto flex min-h-[calc(100svh-7.5rem)] w-full max-w-6xl flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div
          className={`flex w-full max-w-md flex-col items-center text-center ${booted ? "hero-enter" : "hero-wait"}`}
        >
          <p className="hud text-vector-dim">LUNAR TRAILS · VECTOR ARCADE</p>
          <h1 className="mt-4 text-[clamp(2.5rem,7vw,4.5rem)] font-bold uppercase leading-[0.95] tracking-[0.06em] text-vector">
            Lunar <span className="glow-text text-neon">Lander</span>
          </h1>
          <p className="mt-5 max-w-md text-[0.95rem] leading-relaxed tracking-[0.08em] text-vector-dim">
            THROTTLE DOWN, TOUCH DOWN: A VECTOR-ARCADE LANDING SIMULATOR.
            ANGLE YOUR DESCENT AND SET DOWN ON FLAT GROUND.
          </p>

          {/* la multitud orbita la píldora: son los mismos watchers
              de la página, cada uno con su forma, su mirada y su
              color. Solo el grupo es aria-hidden; la cifra la anuncia
              la píldora. */}
          <div className="hero-pilots relative mt-8 h-[230px] w-full max-w-[320px]">
            <p
              aria-label={`${pilotCount} pilots have joined`}
              className="hud absolute left-1/2 top-1/2 z-10 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-3 whitespace-nowrap border border-vector-line bg-void/70 px-5 py-2 text-vector"
            >
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full bg-neon shadow-[0_0_8px_var(--glow-strong)]"
              />
              {pilotCount} PILOTS
            </p>
            <div aria-hidden="true">
              {Array.from({ length: shown }, (_, i) => {
                  const spot = spotFor(i);
                  const shape = SHAPE_LIST[i % SHAPE_LIST.length];
                  const look = EYE_LIST[(i * 5 + 3) % EYE_LIST.length];
                  return (
                    <span
                      key={`${shape}-${look}-${i}`}
                      ref={(el) => {
                        measureRefs.current[i] = el;
                      }}
                      className="absolute"
                      style={
                        {
                          "--pilot": `${spot.size}px`,
                          "--pilot-color": COLORS[i % COLORS.length],
                          left: `calc(50% + ${spot.x.toFixed(1)}px)`,
                          top: `calc(50% + ${spot.y.toFixed(1)}px)`,
                          transform: `translate(-50%, -50%) rotate(${spot.tilt}deg)`,
                        } as CSSProperties
                      }
                    >
                      <span
                        ref={(el) => {
                          bodyRefs.current[i] = el;
                        }}
                        className="block"
                      >
                        <span
                          className="hero-lander block"
                          style={{ animationDelay: `${-(i * 0.45)}s` }}
                        >
                          <Watcher
                            size={spot.size}
                            shape={shape}
                            eyes={look}
                            idle
                          />
                        </span>
                      </span>
                    </span>
                  );
                },
              )}
            </div>
          </div>

          <Link
            href={isSignedIn ? "/game" : "/signin"}
            className="hud mt-8 w-full shrink-0 border-2 border-neon bg-neon px-12 py-4 text-[0.95rem] font-semibold tracking-[0.22em] text-void shadow-[0_0_26px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon hover:shadow-[0_0_34px_var(--glow-strong)]"
          >
            PLAY
          </Link>
          <Link
            href="/game"
            className="hud mt-4 w-full shrink-0 border border-vector-line bg-transparent px-12 py-4 text-[0.95rem] font-semibold tracking-[0.22em] text-vector transition-colors duration-300 hover:border-neon/70 hover:text-neon"
          >
            PLAY AS GUEST
          </Link>
          <p className="hud mt-6 text-vector-dim">
            NO ACCOUNT YET?{" "}
            <Link
              href="/signin?mode=register"
              className="text-neon underline-offset-4 transition-colors hover:underline"
            >
              CREATE ONE
            </Link>
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
            <Link
              href="/leaderboard"
              className="hud text-neon underline-offset-4 transition-colors hover:underline"
            >
              VIEW LEADERBOARD →
            </Link>
            <span className="hud text-vector-mid">
              {String(modes.length).padStart(2, "0")} GAME MODES
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
