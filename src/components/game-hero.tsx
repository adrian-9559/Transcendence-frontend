"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { modes } from "@/data/modes";
import { useAuth } from "@/components/auth-provider";
import { BootSequence } from "./boot-sequence";
import { Lander, Ridge, Stars } from "./vector-scene";

/* ══ game hero ════════════════════════════════════════════════
    Pantalla completa: el fondo es el espacio (estrellas, cresta y
    naves flotando) y encima un manifiesto —tipografía gigante a
    sangre, menú en filas de terminal que se invierten al pasar, y
    un marco HUD con telemetría. Nada centrado, nada en caja. La
    estética (tokens neón, escena vectorial, tipografía) es la misma
    de siempre. Sin barra arriba: el menú ya trae sus propios
    caminos.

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

/* Una fila del menú: índice, orden y flecha. En reposo es texto
   sobre el vacío; encima —ratón o teclado— se invierte entera a
   neón, como el cursor de un menú de arranque. La última cierra con
   borde abajo para que la lista sea una pieza. */
function MenuRow({
  index,
  href,
  last = false,
  children,
}: {
  index: string;
  href: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`group flex items-baseline gap-5 border-t border-vector-line py-4 transition-colors duration-150 hover:bg-neon focus-visible:bg-neon focus-visible:outline-none ${last ? "border-b" : ""}`}
    >
      <span className="hud text-vector-mid transition-colors group-hover:text-void group-focus-visible:text-void">
        {index}
      </span>
      <span className="tracking-title text-xl text-vector transition-colors group-hover:text-void group-focus-visible:text-void sm:text-2xl">
        {children}
      </span>
      <span
        aria-hidden="true"
        className="hud ml-auto text-neon opacity-0 transition-all group-hover:translate-x-1 group-hover:text-void group-hover:opacity-100 group-focus-visible:translate-x-1 group-focus-visible:text-void group-focus-visible:opacity-100"
      >
        →
      </span>
    </Link>
  );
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

      {/* manifiesto, no tarjeta: tipografía a sangre a la izquierda y
          el menú como filas de terminal. Nada centrado, nada en caja. */}
      <div className="relative z-10 mx-auto flex min-h-[calc(100svh-7.5rem)] w-full max-w-6xl flex-col justify-center px-5 py-10 sm:px-8">
        <span aria-hidden="true" className="pointer-events-none absolute left-5 top-4 h-5 w-5 border-l border-t border-vector-line sm:left-8" />
        <span aria-hidden="true" className="pointer-events-none absolute right-5 top-4 h-5 w-5 border-r border-t border-vector-line sm:right-8" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-4 left-5 h-5 w-5 border-b border-l border-vector-line sm:left-8" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-4 right-5 h-5 w-5 border-b border-r border-vector-line sm:right-8" />
        <div className={booted ? "hero-enter" : "hero-wait"}>
          <div className="flex items-center justify-between gap-4 border-b border-vector-line pb-3">
            <p className="hud text-vector-dim">LUNAR TRAILS · VECTOR ARCADE</p>
            <p className="hud flex items-center gap-2 text-vector-mid">
              <span aria-hidden="true" className="blink inline-block h-1.5 w-1.5 rounded-full bg-neon" />
              SYS.CHECK OK
            </p>
          </div>

          {/* El `aria-label` dice la frase entera: la segunda línea es
              contorno decorativo (`aria-hidden`) y sin él el titular
              quedaría cojo para quien no la ve. */}
          <h1
            aria-label="Throttle down, touch down."
            className="mt-6 font-bold uppercase leading-[0.88] tracking-[0.02em]"
          >
            <span className="block text-[clamp(3rem,11vw,8.5rem)] text-vector">
              THROTTLE
            </span>
            <span aria-hidden="true" className="hero-outline block text-[clamp(3rem,11vw,8.5rem)]">
              DOWN,
            </span>
            <span className="glow-text block text-[clamp(3rem,11vw,8.5rem)] text-neon">
              TOUCH
            </span>
            <span className="block text-[clamp(3rem,11vw,8.5rem)] text-vector">
              DOWN.
            </span>
          </h1>

          <nav aria-label="Main" className="mt-10 max-w-xl">
            <MenuRow index="01" href={isSignedIn ? "/game" : "/signin"}>
              PLAY
            </MenuRow>
            <MenuRow index="02" href="/game">
              PLAY AS GUEST
            </MenuRow>
            <MenuRow index="03" href="/signin?mode=register" last>
              CREATE ACCOUNT
            </MenuRow>
          </nav>

          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3">
            <Link
              href="/leaderboard"
              className="hud text-vector underline-offset-4 transition-colors hover:underline"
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
