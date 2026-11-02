"use client";

import { useState } from "react";
import { modes } from "@/data/modes";
import { SplitHero } from "@/components/layout/split-hero";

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
    <SplitHero
      modes={modes}
      selected={selected}
      launched={launched}
      onSelect={select}
      onPlay={play}
    />
  );
}
