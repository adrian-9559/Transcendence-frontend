"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { modes } from "@/data/modes";
import { SplitHero } from "@/components/layout/split-hero";

const UnityGame = dynamic(
  () => import("@/components/game/unity-game").then((m) => m.UnityGame),
  { ssr: false },
);

/* ══ mode select ═══════════════════════════════════════════════
   La selección vive aquí y no dentro del SplitHero: `launched` es
   deliberadamente distinto de `selected` — las mitades los tratan
   distinto (elegir ilumina, lanzar pone MODULE PENDING).

   Mientras se juega, el héroe **desaparece** y el módulo Unity
   ocupa la página entera desde arriba (antes se quedaba debajo y
   había que hacer scroll: parecía que PLAY no hacía nada). Al
   salir del menú del juego vuelve el héroe con la última mitad
   elegida iluminada. */

export function ModeSelectScreen() {
  const [selected, setSelected] = useState<string | null>(null);
  const [launched, setLaunched] = useState<string | null>(null);

  const select = (id: string) => {
    setSelected((current) => (id === current ? null : id));
    if (id !== selected) setLaunched(null);
  };

  const play = (id: string) => {
    setSelected(id);
    setLaunched(id);
    /* Pantalla completa en el MISMO gesto del clic: pedida cuando
       Unity ya cargó, el navegador la rechaza por no haber gesto
       reciente. Si la deniega, el modo inmersivo del módulo (clase
       `game-immersive`) se apaña solo sin barra ni scroll. */
    if (typeof document.documentElement.requestFullscreen === "function") {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const closeGame = () => {
    setLaunched(null);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  if (launched) {
    return (
      <UnityGame
        key={launched}
        modeId={launched}
        onClose={closeGame}
      />
    );
  }

  return (
    <div className="space-y-6">
      <SplitHero
        modes={modes}
        selected={selected}
        launched={launched}
        onSelect={select}
        onPlay={play}
      />
    </div>
  );
}
