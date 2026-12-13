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

   Re-elegir el modo bloqueado lo libera, y elegir con algo pendiente
   limpia lo pendiente: un chip MODE PENDING apuntando al modo que
   acabas de cambiar es mentira. */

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
  };

  return (
    <div className="space-y-6">
      <SplitHero
        modes={modes}
        selected={selected}
        launched={launched}
        onSelect={select}
        onPlay={play}
      />
      {launched && (
        <UnityGame
          key={launched}
          modeId={launched}
          onClose={() => setLaunched(null)}
        />
      )}
    </div>
  );
}
