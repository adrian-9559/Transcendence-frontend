"use client";

import {
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { Mode } from "@/data/modes";
import { useSettings } from "@/components/settings-provider";
import { Lander, Ridge, Stars } from "./vector-scene";

type SplitHeroProps = {
  modes: Mode[];
  selected: string | null;
  launched: string | null;
  onSelect: (id: string) => void;
  onPlay: (id: string) => void;
};

/* ══ the split ═══════════════════════════════════════════════
   Two halves of one screen, cut on a diagonal, each one a mode.
   The cut is a `clip-path` rather than two columns so the edge can
   lean: a grid would give a straight vertical seam, and the lean is
   the whole reason the composition reads as two scenes meeting
   rather than as a list.

   The percentages live in globals.css as `--seam-top` / `--seam-bottom`
   and are read back here, so the clip-paths, the padding and the
   pointer maths cannot drift apart.

   Each half is an <article>, not a <button>: it has to hold a real
   button for PLAY, and a button inside a button is not a button. The
   whole half is still clickable through an overlay button that
   carries the name for anyone who cannot see it, which is the same
   arrangement mode-cards.tsx uses. */

export function SplitHero({
  modes,
  selected,
  launched,
  onSelect,
  onPlay,
}: SplitHeroProps) {
  const { reduceMotion } = useSettings();

  /* ── the magnifier ─────────────────────────────────────────
     The dock's trick, moved onto the halves: scale falls off with
     distance from the pointer instead of applying only to what is
     under it, which is what stops it reading as two pictures that
     happen to resize. With only two halves "distance" is just
     under-or-over, so it is the seam that decides — and the seam
     leans, so which half you are in changes as you move down the
     page, which is the point.

     Magnified under the pointer and shrunk away from it, so the pair
     always reads as one of them being nearer.

     What is scaled is the CONTENT of each half, never the half:
     the clip-path is the seam, and a scaled half would take its
     edge with it and tear the two apart. */
  const [hover, setHover] = useState<number | null>(null);
  const hero = useRef<HTMLElement | null>(null);

  /* The magnification is an inline transform this component writes
     from JS, so no stylesheet rule can switch it off — it has to
     read the same setting the rest of the page does and flatten
     itself instead. */
  const amount = reduceMotion ? 0 : 0.045;

  const near = (clientX: number, clientY: number) => {
    const el = hero.current;
    if (!el) return null;

    const frame = el.getBoundingClientRect();
    const slack = 8;

    /* off the hero vertically there is nothing to magnify */
    if (clientY < frame.top - slack || clientY > frame.bottom + slack) {
      return null;
    }

    /* where the seam is at this height, from the same two numbers
       the clip-paths use. The division by 100 is the whole trick:
       the custom properties are percentages, and parseFloat hands
       back 43 for "43%" — used raw, the seam lands four screens to
       the right and every position reports as the left half. */
    const read = (name: string) => {
      const raw = parseFloat(getComputedStyle(el).getPropertyValue(name));
      return Number.isFinite(raw) ? raw / 100 : 0.5;
    };

    const from = read("--seam-top");
    const to = read("--seam-bottom");
    const t = frame.height ? (clientY - frame.top) / frame.height : 0;
    const seamX = frame.left + frame.width * (from + (to - from) * t);

    return clientX < seamX ? 0 : 1;
  };

  /* a mouse magnifies on hover; a finger has to be down, or the hero
     would answer a scroll passing over it */
  const track = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse") return;
    setHover(near(e.clientX, e.clientY));
  };

  const zoomOf = (i: number) => {
    if (hover === null) return 1;
    const d = Math.abs(i - hover);
    /* the dock's raised cosine over the reach: 1 under the pointer,
       easing to nothing past it */
    const f = d > 1 ? 0 : (1 + Math.cos((Math.PI * d) / 2)) / 2;
    return 1 + (i === hover ? amount : -amount) * f;
  };

  return (
    <section
      className="split-hero"
      aria-label="Game modes"
      ref={hero}
      onPointerMove={track}
      onPointerLeave={() => setHover(null)}
    >
      {modes.map((mode, i) => {
        const side = i === 0 ? "left" : "right";
        const state =
          selected === mode.id ? "selected" : selected ? "dimmed" : "idle";
        const isLaunched = launched === mode.id;
        const d = hover === null ? null : Math.abs(i - hover);

        return (
          <article
            key={mode.id}
            data-side={side}
            data-state={state}
            data-near={d !== null && d <= 1 ? d : undefined}
            className="split-half"
            style={{ "--z": zoomOf(i) } as CSSProperties}
          >
            {/* the whole half, for choosing. PLAY sits on top of it
                and stops the press from reaching here. */}
            <button
              type="button"
              onClick={() => onSelect(mode.id)}
              aria-pressed={selected === mode.id}
              className="split-hit"
            >
              <span className="sr-only">Select {mode.title} mode</span>
            </button>

            {/* the scene, behind everything and never a target */}
            <div className="split-scene" aria-hidden="true">
              <Stars />
              <div className="split-scene-lander">
                <Lander className="h-full w-full" />
              </div>
              <Ridge variant={mode.variant} className="split-scene-ridge" />
            </div>

            <div className="split-face">
              <div className="split-meta">
                <span className="hud text-vector-mid">{mode.index}</span>
                <span className="hud text-vector-dim">
                  {isLaunched
                    ? "MODULE PENDING"
                    : state === "selected"
                      ? "LOCKED"
                      : state === "dimmed"
                        ? "STANDBY"
                        : "AVAILABLE"}
                </span>
              </div>

              {/* the corner the reference puts the headline in: the
                  left half reads from its left edge, the right half
                  mirrors it, so the two blocks face each other across
                  the seam instead of both drifting left. */}
              {/* No blurb here. The headline is built out of the same
                  two facts the blurb opens with, so setting both says
                  the same sentence twice at two sizes — and the
                  reference sets none. It stays on the card below,
                  where there is room to read a sentence. */}
              <div className="split-title">
                <p className="split-kicker glow-text">{mode.title}</p>
                <p className="split-headline">
                  <span>{mode.headline[0]}</span>
                  <span>{mode.headline[1]}</span>
                </p>
              </div>
            </div>

            <div className="split-play">
              {isLaunched ? (
                <span className="hud split-play-chip">MODULE PENDING</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onPlay(mode.id)}
                  className="hud split-play-btn"
                >
                  PLAY
                </button>
              )}
            </div>
          </article>
        );
      })}

      {/* The seam itself. An SVG line rather than a rotated div: the
          cut leans by a different number of degrees at every width,
          and a line drawn between the same two percentages as the
          clip-paths stays welded to them for free. `none` keeps the
          slope from flattening the stroke; without it the hairline
          would come out thick on one axis and thin on the other. */}
      <svg
        className="split-seam"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <line
          x1="43"
          y1="0"
          x2="57"
          y2="100"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* chevrons on the seam, and the cue that says there is more */}
      <div className="split-chevrons" aria-hidden="true">
        <span>&gt;</span>
        <span>&gt;</span>
        <span>&gt;</span>
      </div>

      <a className="split-cue" href="#game">
        <span className="split-cue-ring">
          <span className="hud">SCROLL</span>
          <span className="hud">DOWN</span>
        </span>
      </a>

      {/* the four corner marks. Purely a frame: they say "this is a
          viewport", which is what the reference is selling. */}
      <div className="split-frame" aria-hidden="true">
        <span className="split-corner split-corner--tl" />
        <span className="split-corner split-corner--tr" />
        <span className="split-corner split-corner--bl" />
        <span className="split-corner split-corner--br" />
      </div>
    </section>
  );
}
