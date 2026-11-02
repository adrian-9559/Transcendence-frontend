"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { leaderboard } from "@/data/leaderboard";
import { modes } from "@/data/modes";
import { useAuth } from "@/components/auth/auth-provider";
import { BootSequence } from "@/components/layout/boot-sequence";
import { Lander, Ridge, Stars } from "@/components/layout/vector-scene";

/* ══ game hero: el mueble ═════════════════════════════════════
    La portada es una recreativa: arriba la tira de 1UP/HI-SCORE, en
    medio la marquesina iluminada con el título, y debajo la botonera
    —botones gordos redondos que se hunden al pulsarlos—. PLAY abre
    el selector (o el login); invitado y crear cuenta, al lado en
    pequeño. Sin sesión parpadea INSERT COIN; con ella hay crédito.
    La estética (tokens, escena vectorial, píxel) es la misma de
    siempre. Sin barra arriba: el mueble ya trae sus caminos.

    Antes de eso, el arranque: `BootSequence` cubre la página hasta
    contar a cien, y el menú entra al disolverse. Una vez por pestaña
    —volver aquí dentro de la misma sesión no lo repite— y nunca sin
    movimiento, donde el menú sale directo. */

/* El récord que enseña la tira: el primero del mock, que es lo único
   que hay hasta que el backend diga otra cosa. */
const HI_SCORE = leaderboard[0]?.score ?? 0;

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

  /* La intro tapa el menú mientras corre. Si el piloto empieza a
     navegar con Tab, se quita enseguida para que el foco nunca avance
     por controles invisibles detrás de la pantalla de arranque. */
  useEffect(() => {
    if (booted) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Tab") finishBoot();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [booted, finishBoot]);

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

      {/* el mueble: tira arcade, marquesina y botonera, todo centrado
          como una pantalla tras el cristal */}
      <div className="relative z-10 mx-auto flex min-h-[calc(100svh-7.5rem)] w-full max-w-6xl flex-col items-center justify-center px-5 py-10 text-center sm:px-8">
        <div
          className={`flex w-full max-w-xl flex-col items-center ${booted ? "hero-enter" : "hero-wait"}`}
        >
          {/* la tira de arriba de toda recreativa: tú, el récord y el
              crédito. Sin sesión parpadea INSERT COIN en su sitio. */}
          <div
            aria-label={`High score ${HI_SCORE.toLocaleString("en-US")}`}
            className="flex w-full items-baseline justify-between gap-4 border-b border-vector-line pb-3"
          >
            <p className="hud text-vector-dim">1UP</p>
            <p className="hud text-vector">
              HI-SCORE {HI_SCORE.toLocaleString("en-US")}
            </p>
            {isSignedIn ? (
              <p className="hud text-vector-dim">CREDIT 01</p>
            ) : (
              <p className="hud blink text-vector-dim">INSERT COIN</p>
            )}
          </div>

          {/* la marquesina: el título en luz entre dos tiras de
              bombillas. H1 de verdad para quien no la ve. */}
          <div className="cab-marquee mt-8 w-full px-6 py-6 sm:px-10 sm:py-8">
            <span aria-hidden="true" className="cab-bulbs mb-5 block" />
            <p className="hud text-vector-dim">LUNAR TRAILS · VECTOR ARCADE</p>
            <h1 className="mt-3 text-[clamp(2.5rem,8vw,4.5rem)] font-bold uppercase leading-[0.95] tracking-[0.04em] text-vector">
              Lunar <span className="glow-text text-neon">Lander</span>
            </h1>
            <span aria-hidden="true" className="cab-bulbs mt-5 block" />
          </div>

          {/* la botonera: PLAY grande en medio, invitado y crear a los
              lados. Redondos que se hunden al pulsarlos, como los de
              verdad. */}
          <nav aria-label="Main" className="mt-10 flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
            <Link
              href={isSignedIn ? "/game" : "/signin"}
              className="cab-btn cab-btn-big hud order-first sm:order-2"
            >
              PLAY
            </Link>
            {!isSignedIn && (
              <Link href="/game" className="cab-btn hud sm:order-1" aria-label="Play as guest">
                GUEST
              </Link>
            )}
            {!isSignedIn && (
              <Link href="/signin?mode=register" className="cab-btn hud sm:order-3" aria-label="Create account">
                JOIN
              </Link>
            )}
          </nav>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
            <Link
              href="/leaderboard"
              className="hud text-vector underline-offset-4 transition-colors hover:underline"
            >
              VIEW RANKING →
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
