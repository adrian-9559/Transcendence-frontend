"use client";

import Link from "next/link";
import { leaderboard } from "@/data/leaderboard";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { Stars } from "@/components/layout/vector-scene";

/* ══ game hero: el mueble ═════════════════════════════════════
    La portada es una recreativa: arriba la tira de 1UP/HI-SCORE, en
    medio la marquesina iluminada con el título, y debajo la botonera
    —botón gordo redondo que se hunde al pulsarlo—. PLAY abre el
    selector (o el login). Sin sesión parpadea INSERT COIN; con ella hay crédito.
    La estética (tokens, escena vectorial, píxel) es la misma de
    siempre. Sin barra arriba: el mueble ya trae sus caminos.

    Sin pantalla de carga al entrar: el menú sale directo. La
    `BootSequence` se queda guardada para ponerla al pulsar PLAY. */

/* El récord que enseña la tira: el primero del mock, que es lo único
   que hay hasta que el backend diga otra cosa. */
const HI_SCORE = leaderboard[0]?.score ?? 0;

export function GameHero() {
  /* Con sesión, PLAY va directo al selector; sin ella, primero por
     /signin, que a la vuelta deja en /game. */
  const { isSignedIn } = useAuth();
  const { t } = useLanguage();
  return (
    <section
      aria-label="Lunar Lander — Vector Edition"
      className="relative isolate overflow-hidden"
    >
      {/* escena vectorial del juego, solo fondo: estrellas, la nave
          cruzando y la cresta abajo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 text-neon-soft"
      >
        <Stars />
      </div>

      {/* el mueble: tira arcade, marquesina y botonera, todo centrado
          como una pantalla tras el cristal */}
      <div className="relative z-10 mx-auto flex min-h-[calc(100svh-7.5rem)] w-full max-w-6xl flex-col items-center justify-center px-5 py-10 text-center sm:px-8">
        <div
          className="hero-enter flex w-full max-w-xl flex-col items-center"
        >
          {/* la tira de arriba de toda recreativa: tú, el récord y el
              crédito. Sin sesión parpadea INSERT COIN en su sitio. */}
          <div
            aria-label={t("home.hiscore", { score: HI_SCORE.toLocaleString("en-US") })}
            className="flex w-full items-baseline justify-between gap-4 border-b border-vector-line pb-3"
          >
            <p className="hud text-vector-dim">1UP</p>
            <p className="hud text-vector">
              {t("home.hiscore", { score: HI_SCORE.toLocaleString("en-US") })}
            </p>
            {isSignedIn ? (
              <p className="hud text-vector-dim">{t("home.credit")}</p>
            ) : (
              <p className="hud blink text-vector-dim">{t("home.insertCoin")}</p>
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

          {/* la botonera: PLAY grande en medio, como el de una recreativa. */}
          <nav aria-label={t("home.main")} className="mt-10 flex items-center justify-center">
            <Link
              href={isSignedIn ? "/game" : "/signin?from=play"}
              className="cab-btn cab-btn-big hud"
            >
              {t("home.play")}
            </Link>
          </nav>
        </div>
      </div>
    </section>
  );
}
