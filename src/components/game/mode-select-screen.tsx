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
   nada). Al salir con MENU el héroe vuelve sin selección, como al
   entrar directo: si quedara elegida la mitad jugada, la otra
   seguiría `dimmed` y su remarcado al pasar el puntero no se vería. */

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
    /* La selección se suelta también al volver: `play` la dejó en el
       modo jugado y, si sobrevive, el héroe se remonta con esa mitad
       `selected` (LOCKED, PLAY siempre visible) y la otra `dimmed`
       (opacidad .3): al cambiar de lado, la mitad bajo el puntero
       gana el glow de `data-near="0"` pero se queda apagada, y la
       jugada sigue iluminada tenga el puntero donde tenga. */
    setSelected(null);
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
