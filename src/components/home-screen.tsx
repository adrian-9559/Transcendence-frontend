"use client";

import { useState } from "react";
import { modes } from "@/data/modes";
import { GameHero } from "./game-hero";
import { SplitHero } from "./split-hero";

/* ══ home ═════════════════════════════════════════════════════
   Hero de identidad arriba, selector de modos debajo.
   La selección vive aquí y no dentro del hero: el CTA "PLAY NOW"
   es un ancla a `#game`, no un segundo selector.

   `launched` is deliberately separate from `selected`: the halves
   treat them differently — selecting a mode lights it, launching one
   swaps PLAY for MODULE PENDING — so collapsing them into a single
   flag would lose the distinction the copy depends on. */

export function HomeScreen() {
  const [selected, setSelected] = useState<string | null>(null);
  const [launched, setLaunched] = useState<string | null>(null);

  /* Re-picking the locked mode releases it, and a pick while
     something is pending clears the pending: a MODE PENDING chip
     pointing at the mode you just changed to is a lie. */
  const select = (id: string) => {
    setSelected((current) => (id === current ? null : id));
    if (id !== selected) setLaunched(null);
  };

  const play = (id: string) => {
    setSelected(id);
    setLaunched(id);
  };

  return (
    <>
      <GameHero />
      {/* el `id` vive en el wrapper y no en el SplitHero: su archivo
          no se toca, y el ancla `/#game` del dock y del CTA sigue
          funcionando igual que antes */}
      <div id="game" className="scroll-mt-24">
        <SplitHero
          modes={modes}
          selected={selected}
          launched={launched}
          onSelect={select}
          onPlay={play}
        />
      </div>
    </>
  );
}
