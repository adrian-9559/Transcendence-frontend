"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { themes } from "@/data/themes";
import { Watcher } from "./eye-tracker";
import { Lander, Ridge, Stars } from "./vector-scene";

/* ══ game hero ════════════════════════════════════════════════
   La identidad del juego: nombre, tagline, comunidad y CTA.
   El CTA es un ancla a `#game` (el selector de modos):
   scroll suave vía `scroll-behavior: smooth` en globals.css.

   Alineación: una sola columna flex con `items-center` y ritmo
   vertical fijo. Nada absoluto cruza la zona de texto: el lander
   va en flujo como emblema, y la escena (estrellas, cresta) solo
   vive en el fondo. */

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

/* La multitud como óvalo con el número en el centro: anillos
   elípticos a su alrededor (12 fuera, 8 dentro) con jitter fijo
   por índice — determinista para no romper la hidratación.
   NUMBER_RX/RY es la hitbox del número SOLO (la etiqueta vive
   debajo, fuera del grupo): incluye margen para el cuerpo de los
   avatares, no solo sus centros, así que ni la rozan. */
const NUMBER_RX = 85;
const NUMBER_RY = 56;

const RINGS = [
  { count: 12, rx: 140, ry: 92, sMin: 27, sVar: 13, offset: 0.3 },
  { count: 8, rx: 112, ry: 76, sMin: 32, sVar: 13, offset: 0.9 },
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
   Dos cuerpos: el ratón aparta a los personajillos al pasar entre
   ellos, y la hitbox del número los mantiene fuera del centro —
   aunque el ratón los empuje hacia ella, la rodean en vez de
   pisarla. Solo el CUERPO se mueve — los ojos siguen a lo suyo en
   `idle`, con sus vistazos asíncronos individuales. */

const PUSH_RADIUS = 140;
const PUSH_SHIFT = 16;
/* fuerza con la que el número expulsa a quien entra en su elipse */
const NUMBER_PUSH = 48;

export function GameHero() {
  /* medición en la capa estática, escritura en la capa física: si
     se midiera lo que se escribe, el desplazamiento entraría en
     su propio cálculo y el muelle oscilaría. */
  const measureRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bodyRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const numberRef = useRef<HTMLDivElement | null>(null);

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
      const n = numberRef.current?.getBoundingClientRect();
      const nx = n ? n.left + n.width / 2 : 0;
      const ny = n ? n.top + n.height / 2 : 0;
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
        /* la hitbox del número: distancia normalizada a su elipse;
           dentro de ella, expulsión hacia fuera por el camino corto */
        if (n) {
          const ndx = r.left + r.width / 2 - nx;
          const ndy = r.top + r.height / 2 - ny;
          const nd = Math.hypot(ndx / NUMBER_RX, ndy / NUMBER_RY);
          if (nd < 1 && nd > 0.001) {
            const dd = Math.hypot(ndx, ndy) || 1;
            const push = (1 - nd) * NUMBER_PUSH;
            tx += (ndx / dd) * push;
            ty += (ndy / dd) * push;
          }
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
      {/* escena vectorial del juego, solo fondo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 text-neon-soft"
      >
        <Stars />
        <span className="absolute inset-0 bg-[radial-gradient(70%_55%_at_50%_42%,var(--glow-soft),transparent_70%)]" />
        <Ridge
          variant="peak"
          className="absolute inset-x-0 bottom-0 h-[30%] w-full opacity-70"
        />
        <span className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-void via-void/60 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-[calc(100svh-7.5rem)] w-full max-w-4xl flex-col items-center justify-center px-5 py-6 text-center sm:px-8">
        {/* emblema en flujo: nunca se solapa con el texto */}
        <div aria-hidden="true" className="hero-lander text-neon">
          <Lander className="h-20 w-16 sm:h-24 sm:w-[4.5rem]" />
        </div>

        <h1 className="mt-8 text-[clamp(2.6rem,9vw,5.5rem)] font-bold uppercase leading-[0.95] tracking-[0.06em] text-vector">
          Lunar <span className="glow-text text-neon">Lander</span>
        </h1>

        {/* prueba de comunidad: la multitud rodea la cifra —
            son los mismos watchers de la página, cada uno con su
            forma, su mirada y su color. Solo el grupo es aria-hidden
            (unlabeled para el lector); la cifra y su etiqueta van
            fuera de él, y la etiqueta debajo del óvalo para que no
            la tape nadie. */}
        <div className="mt-6 flex flex-col items-center">
          <div className="hero-pilots relative mx-auto h-[284px] w-full max-w-[370px]">
            {/* la cifra, en el centro y por encima: su hitbox la
                protege en la física de abajo. El velo detrás es la
                misma caída a void de la escena: el terreno se
                apaga bajo ella en vez de pasar por las cifras. */}
            <div
              ref={numberRef}
              className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="absolute inset-0 -z-10 bg-[radial-gradient(closest-side,var(--color-void),transparent)]" />
              <span
                aria-label={`${pilotCount} pilots have joined`}
                className="glow-text block text-[clamp(2.6rem,7vw,4.25rem)] font-semibold leading-none tracking-[0.08em] text-neon tabular-nums"
              >
                {pilotCount}
              </span>
            </div>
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

          <p className="hud mt-5 text-vector">PILOTS HAVE JOINED</p>

          <a
            href="#game"
            className="hud mt-7 shrink-0 border-2 border-neon bg-neon px-12 py-4 text-[0.95rem] font-semibold tracking-[0.22em] text-void shadow-[0_0_26px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon hover:shadow-[0_0_34px_var(--glow-strong)]"
          >
            PLAY NOW
          </a>
        </div>
      </div>
    </section>
  );
}
