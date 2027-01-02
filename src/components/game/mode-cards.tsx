"use client";

import type { Mode } from "@/data/modes";
import { Lander, Ridge, Stars, Thrust, WarpStars } from "@/components/layout/vector-scene";

type ModeCardsProps = {
  modes: Mode[];
  selected: string | null;
  launched: string | null;
  onSelect: (id: string) => void;
  onPlay: (id: string) => void;
};

export function ModeCards({
  modes,
  selected,
  launched,
  onSelect,
  onPlay,
}: ModeCardsProps) {
  return (
    <div className="mode-grid flex flex-col gap-3 sm:flex-row">
      {modes.map((mode) => {
        const comingSoon = mode.status === "coming-soon";
        const state = comingSoon
          ? "idle"
          : selected === mode.id
            ? "selected"
            : selected
              ? "dimmed"
              : "idle";
        const isLaunched = launched === mode.id;

        return (
          <article
            key={mode.id}
            data-state={state}
            data-availability={comingSoon ? "coming-soon" : undefined}
            data-multiplayer={mode.multiplayer ? "true" : undefined}
            className="mode-card wire relative flex min-h-[300px] flex-col justify-between overflow-hidden p-5 text-vector sm:min-h-[400px] sm:p-6"
          >
            <button
              type="button"
              onClick={() => onSelect(mode.id)}
              aria-pressed={selected === mode.id}
              disabled={comingSoon}
              className="absolute inset-0 z-10"
            >
              <span className="sr-only">
                {comingSoon
                  ? `${mode.title} mode — coming soon`
                  : `Select ${mode.title} mode`}
              </span>
            </button>

            <div className="pointer-events-none relative z-20">
              <div className="flex items-start justify-between gap-4">
                <span className="hud text-vector-mid">{mode.index}</span>
                <span className="hud text-vector-dim">
                  {comingSoon ? "COMING SOON" : null}
                  {!comingSoon && state === "selected" ? "SELECTED" : null}
                  {!comingSoon && state === "dimmed" ? "STANDBY" : null}
                  {!comingSoon && state === "idle" ? "AVAILABLE" : null}
                </span>
              </div>

              <div className="mt-10 space-y-4">
                <h3 className="mode-title tracking-title text-[clamp(1.1rem,2.4vw,1.9rem)] leading-none">
                  {mode.title}
                </h3>
                <p className="hud max-w-[34ch] text-[0.8125rem] leading-relaxed text-vector-dim">
                  {mode.blurb}
                </p>
              </div>
            </div>

            <div className="mode-play absolute inset-0 z-20 flex items-center justify-center">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-1/2 h-28 -translate-y-1/2 bg-neon/12 blur-3xl"
              />
              {isLaunched ? (
                <span className="hud relative border border-vector-line bg-void/80 px-5 py-3 text-vector-mid backdrop-blur-sm">
                  MODULE PENDING
                </span>
              ) : comingSoon ? (
                <span className="hud relative border border-dashed border-vector-mid bg-void/80 px-5 py-3 tracking-[0.3em] text-vector backdrop-blur-sm">
                  COMING SOON
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onPlay(mode.id)}
                  className="hud pointer-events-auto cursor-pointer relative border-2 border-neon bg-neon px-9 py-4 text-[0.95rem] font-semibold tracking-[0.22em] text-void shadow-[0_0_26px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon hover:shadow-[0_0_34px_var(--glow-strong)]"
                >
                  PLAY
                </button>
              )}
            </div>

            <div className="mode-scene pointer-events-none absolute inset-0 text-neon-soft">
              <Stars />
              {comingSoon || mode.multiplayer ? (
                <>
                  <WarpStars />
                  <div className="mode-race-lead absolute right-7 top-[24%] h-14 w-12">
                    <Lander className="h-full w-full" />
                    <div className="mode-thrust">
                      <Thrust className="h-full w-full" />
                    </div>
                  </div>
                  <div className="mode-race-rival absolute right-16 top-[17%] h-14 w-12 opacity-85">
                    <Lander className="h-full w-full" />
                    <div className="mode-thrust">
                      <Thrust className="h-full w-full" />
                    </div>
                  </div>
                </>
              ) : (
                <div className="mode-single absolute right-8 top-[22%] h-14 w-12">
                  <Lander className="h-full w-full" />
                  <div className="mode-thrust">
                    <Thrust className="h-full w-full" />
                  </div>
                </div>
              )}
              <Ridge
                variant={mode.variant}
                className="absolute inset-x-0 bottom-0 h-1/2"
              />
            </div>
          </article>
        );
      })}
    </div>
  );
}
