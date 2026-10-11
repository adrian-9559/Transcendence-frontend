"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { modes } from "@/data/modes";
import { useAuth } from "@/components/auth-provider";
import { BootSequence } from "./boot-sequence";
import { Lander, Ridge, Stars } from "./vector-scene";

/* ══ game hero ════════════════════════════════════════════════
    Pantalla completa: el fondo es el espacio (estrellas, cresta y
    naves flotando) y el contenido va CENTRADO en una sola columna —
    titular y CTAs apilados, sin nada entre medias. La estética
    (tokens neón, escena vectorial, tipografía) es la misma de
    siempre. Sin barra arriba: el menú ya trae sus propios caminos.

    Antes de eso, el arranque: `BootSequence` cubre la página hasta
    contar a cien, y el menú entra al disolverse. Una vez por pestaña
    —volver aquí dentro de la misma sesión no lo repite— y nunca sin
    movimiento, donde el menú sale directo.

    CTAs: PLAY lleva a `/game` (el selector de modos) si hay sesión
    y a `/signin` si no — tras entrar, `/signin` devuelve a `/game`.
    Debajo, jugar como invitado sin cuenta y crear una. */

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
