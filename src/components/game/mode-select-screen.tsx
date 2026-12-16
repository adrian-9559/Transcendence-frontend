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
   ocupa su sitio, justo debajo del dock (antes se quedaba debajo
   del héroe y había que hacer scroll: parecía que PLAY no hacía
   nada). Al salir con MENU vuelve el héroe con la última mitad
   elegida iluminada. */

export function ModeSelectScreen() {
  const [selected, setSelected] = useState<string | null>(null);
  const [launched, setLaunched] = useState<string | null>(null);

  const select = (id: string) => {
    if (modes.find((mode) => mode.id === id)?.status === "coming-soon") return;
    setSelected((current) => (id === current ? null : id));
    if (id !== selected) setLaunched(null);
  };

  const play = (id: string) => {
    if (modes.find((mode) => mode.id === id)?.status === "coming-soon") return;
    setSelected(id);
    setLaunched(id);
  };

  const closeGame = () => {
    setLaunched(null);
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
