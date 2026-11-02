"use client";

import type { Mode } from "@/data/modes";
import { modes } from "@/data/modes";
import { flightHud, Hud } from "@/components/shared/hud";
import { ModeCards } from "./mode-cards";

/* The board reads the same selection the split hero writes, so both
   take it as props rather than each keeping a copy — see
   mode-select-screen.tsx for why it lives one level up. */
type GameBoardProps = {
  selected: string | null;
  launched: string | null;
  onSelect: (id: string) => void;
  onPlay: (id: string) => void;
};

export function GameBoard({
  selected,
  launched,
  onSelect,
  onPlay,
}: GameBoardProps) {
  const active = modes.find((mode: Mode) => mode.id === selected);
  const activeLaunch = modes.find((mode: Mode) => mode.id === launched);

  return (
    <section id="game" className="space-y-4" aria-label="Game modes">
      <div className="wire glow-ring px-5 py-5 sm:px-8 sm:py-6">
        <Hud
          left={flightHud.left}
          right={flightHud.right}
          status={
            activeLaunch
              ? { label: "MODULE PENDING", value: activeLaunch.title }
              : active
                ? { label: "MODE LOCKED", value: active.title }
                : { label: "AWAITING INPUT", value: "— — —" }
          }
        />
      </div>

      <ModeCards
        modes={modes}
        selected={selected}
        launched={launched}
        onSelect={onSelect}
        onPlay={onPlay}
      />

      <div className="wire flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <p className="hud blink text-vector">
          {activeLaunch ? "MODULE NOT INTEGRATED" : active ? "READY" : "INSERT COINS"}
        </p>
        <p className="hud text-vector-mid">
          {activeLaunch ? "BUILD UNAVAILABLE" : "NO BUILD SELECTED"}
        </p>
      </div>
    </section>
  );
}
