"use client";

import { useState } from "react";
import { modes } from "@/data/modes";
import { flightHud, Hud } from "./hud";
import { ModeCards } from "./mode-cards";

export function GameBoard() {
  const [selected, setSelected] = useState<string | null>(null);
  const [launched, setLaunched] = useState<string | null>(null);

  const active = modes.find((mode) => mode.id === selected);
  const activeLaunch = modes.find((mode) => mode.id === launched);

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
        onSelect={(id) => {
          setSelected(id === selected ? null : id);
          if (id !== selected) setLaunched(null);
        }}
        onPlay={(id) => {
          setSelected(id);
          setLaunched(id);
        }}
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
