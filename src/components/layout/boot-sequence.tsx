"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { Lander } from "./vector-scene";

/* ── secuencia de arranque ────────────────────────────────────
   AHORA NO SE USA: se quitó de la portada (dic-2026) y se guarda para
   ponerla al pulsar PLAY en un modo de juego.

   Lo que hace: el módulo desciende, el
   porcentaje cuenta hasta cien y la costura —perdón, la barra— se
   llena. Dura lo que tarda en contar (~1.6s) más la disolución, y
   luego llama a `onDone` para que el menú entre.

   Sin movimiento (ni el del sistema ni el de /settings) no se pinta:
   quien la monta decide no hacerlo. Y sin JavaScript no existe, que
   es lo correcto —una pantalla de carga que necesita cargar para
   quitarse es un chiste malo. */

const LINES = [
  "CALIBRATING THRUSTERS",
  "MAPPING RIDGE",
  "COUNTING PILOTS",
  "LOCKING TRAJECTORY",
];

const DURATION = 1600;
const FADE = 480;

export function BootSequence({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage();
  const [progress, setProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let raf = 0;
    let fade: ReturnType<typeof setTimeout> | undefined;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      setProgress(Math.round(t * 100));

      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setLeaving(true);
        fade = setTimeout(onDone, FADE);
      }
    };

    raf = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(fade);
    };
  }, [onDone]);

  const line = LINES[Math.min(LINES.length - 1, Math.floor(progress / (100 / LINES.length)))];

  return (
    <div
      role="status"
      aria-label={t("game.loadingShip")}
      className={`fixed inset-0 z-[60] flex items-center justify-center bg-void ${leaving ? "boot-leaving" : ""}`}
    >
      <div className="flex w-full max-w-xs flex-col items-center px-6 text-center">
        <p className="hud text-vector-dim">LUNAR TRAILS</p>
        <span className="boot-lander mt-6 block text-neon" aria-hidden="true">
          <Lander className="h-16 w-14" />
        </span>
        <p className="hud glow-text mt-6">LUNAR LANDER</p>
        <p className="glow-text mt-2 text-5xl font-bold tabular-nums leading-none text-vector">
          {String(progress).padStart(3, "0")}
        </p>
        <div className="mt-6 h-px w-full bg-vector-line" aria-hidden="true">
          <div className="boot-bar h-px bg-neon shadow-[0_0_8px_var(--glow-strong)]" />
        </div>
        <p className="hud mt-4 text-vector-mid" aria-live="polite">
          {line}
        </p>
      </div>
    </div>
  );
}
