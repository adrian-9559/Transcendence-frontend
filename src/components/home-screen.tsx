"use client";

import { useState } from "react";
import { modes } from "@/data/modes";
import { GameBoard } from "./game-board";
import { SplitHero } from "./split-hero";

/* ══ home ═════════════════════════════════════════════════════
   The selection lives here rather than in either half of the page,
   because the split hero and the board below it are two views of the
   same two modes: choosing ENDLESS in the hero has to light the
   ENDLESS card under it, and the HUD strip reads whichever is
   locked. Held in the hero it would be invisible to the board, and
   held in the board the hero would need to be its child.

   `launched` is deliberately separate from `selected`: the cards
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
      <SplitHero
        modes={modes}
        selected={selected}
        launched={launched}
        onSelect={select}
        onPlay={play}
      />
      {/* the board keeps the page's reading measure; the hero above it
          does not, because it is meant to fill the window */}
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <GameBoard
          selected={selected}
          launched={launched}
          onSelect={select}
          onPlay={play}
        />
      </div>
    </>
  );
}
