"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { Mode } from "@/data/modes";
import { useSettings } from "@/components/settings/settings-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import type { DictKey } from "@/lib/i18n";
import { Lander, Ridge, Stars, Thrust, WarpStars } from "./vector-scene";

type SplitHeroProps = {
  modes: Mode[];
  selected: string | null;
  launched: string | null;
  onSelect: (id: string) => void;
  onPlay: (id: string) => void;
};

/* Where the cut sits at rest, as a percentage of the hero's width at
   the top and at the bottom. globals.css holds the same pair as the
   initial value of --seam-top / --seam-bottom, and reads it back for
   the hit test; these two are only what the magnifier starts from. */
const SEAM_TOP = 43;
const SEAM_BOTTOM = 57;

/* Matches the stacking breakpoint in globals.css (`@media
   (max-width: 900px)`): below it the halves are full-width rows, so
   "which half" is a vertical question answered by the pointer's row,
   not a horizontal one answered by the seam. Kept as a string next
   to the seam constants so the two breakpoints cannot drift apart
   unnoticed. */
const STACK_QUERY = "(max-width: 900px)";

/* How far from the cut the pointer has to be, as a fraction of the
   hero's width, before either half claims it. Big enough that the
   middle reads as unclaimed rather than as whichever side the pointer
   happened to be a pixel further on, and small enough that the halves
   still feel like they answer to the cursor. */
const DEAD_BAND = 0.07;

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
  const { t } = useLanguage();
  const { reduceMotion } = useSettings();
  const modeText = (id: string, field: string) =>
    t(`game.mode.${id}.${field}` as DictKey);

  /* ── the magnifier ─────────────────────────────────────────
     Not a scale: the CUT moves. Hovering a half slides the seam
     towards the far side, and the half under the pointer widens into
     the space the other one gives up. The two clip-paths, the seam
     band, the padding that keeps the text clear of the edge and the
     chevrons all read `--seam-top` / `--seam-bottom`, so writing
     those two numbers moves the whole composition as one piece —
     which is also why nothing can come apart here.

     Which half you are in is read off the seam itself rather than
     off the middle of the screen: the seam leans, so at the top it
     sits left of centre and near the floor right of it, and a fixed
     midline would hand the pointer to the wrong half as you move
     down. */
  const [hover, setHover] = useState<number | null>(null);
  /* A dónde miran las flechas: la mitad bajo el puntero, sea o no
     elegible. `hover` solo reclama mitades jugables (la de RACE no
     ensancha), así que las flechas necesitan su propio apunte: si
     no, nunca podrían mirar a la derecha. */
  const [pointed, setPointed] = useState<number | null>(null);
  const hero = useRef<HTMLElement | null>(null);

  /* Whether the halves are stacked rows (narrow) rather than the
     diagonal split (wide) — read off the same breakpoint the CSS
     stacks at, so the hit test and the layout cannot disagree. */
  const [stacked, setStacked] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(STACK_QUERY);
    const sync = () => setStacked(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  /* The cut is an inline custom property this component writes from
     JS, so no stylesheet rule can switch it off — it has to read the
     same setting the rest of the page does and stand still instead.

     One effect on one state. The cut slides and nothing scales: the
     half under the pointer widens into the room its neighbour gives
     up, and the contents ride along at their own size. */
  const slide = reduceMotion ? 0 : 7;

  const near = (clientX: number, clientY: number) => {
    const el = hero.current;
    if (!el) return null;

    const frame = el.getBoundingClientRect();
    const slack = 8;

    /* off the hero vertically there is nothing to widen */
    if (clientY < frame.top - slack || clientY > frame.bottom + slack) {
      return null;
    }

    /* ── stacked: the pointer's ROW is the answer ─────────────
       The halves are full-width rows with no seam between them, so
       the diagonal maths below would hand the pointer to whichever
       half the seam's ghost happens to put it in — sweeping right
       across the top row would light up the bottom one. The border
       between the rows is unambiguous, so there is no dead band
       here: above it is the first mode, below it the second. */
    if (stacked) {
      const halves = el.querySelectorAll(".split-half");
      if (halves.length !== 2) return null;
      const split = halves[1].getBoundingClientRect().top;
      return clientY < split ? 0 : 1;
    }

    /* where the seam is at this height. The division by 100 is the
       whole trick: these are percentages, and parseFloat hands back
       43 for "43%" — used raw the seam lands four screens to the
       right and every position reports as the left half. */
    const read = (name: string) => {
      const raw = parseFloat(getComputedStyle(el).getPropertyValue(name));
      return Number.isFinite(raw) ? raw / 100 : 0.5;
    };

    const from = read("--seam-top");
    const to = read("--seam-bottom");
    const t = frame.height ? (clientY - frame.top) / frame.height : 0;
    const seamX = frame.left + frame.width * (from + (to - from) * t);

    /* ── the dead band ──────────────────────────────────────
       Either side of the middle there is a strip where NEITHER half
       is under the pointer, and the magnifier stands down: the cut
       returns to rest, both halves go back to their own size, and
       nothing lights up. It is what makes the effect legible — a
       cut that answered to every pixel either side of itself would
       flicker the whole way across, and the one gesture the dead
       band exists to make room for is the pointer travelling between
       the two halves.

       Measured against the cut's RESTING position, not its current
       one. That was the first version and it was wrong in a way
       only the pointer could show: the cut moves to whichever side
       you claimed, so a band measured from it drifted with it, and
       the same spot on the screen came out claimed or neutral
       depending on which side you had come from. Anchored to the
       middle, the strip is where it looks like it is and stays
       there.

       It cannot oscillate. Whichever half is being widened, its cut
       moves AWAY from the pointer — the left half's cut moves right
       and the right half's moves left — so the distance that got
       the pointer into a half only grows once it is in one. */
    const restSeamX =
      frame.left +
      frame.width * ((SEAM_TOP + (SEAM_BOTTOM - SEAM_TOP) * t) / 100);

    if (Math.abs(clientX - restSeamX) < DEAD_BAND * frame.width) return null;

    return clientX < seamX ? 0 : 1;
  };

  /* a mouse moves the cut; a finger has to be down, or the hero would
     answer a scroll passing over it. Las mitades en `coming-soon` no
     se reclaman: la composición se queda a su tamaño de reposo y el
     aviso de la mitad no parpadea con el puntero. Las flechas, en
     cambio, sí apuntan a la mitad bajo el puntero sea cual sea, para
     que cambien de dirección según el modo. */
  const track = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const target = near(e.clientX, e.clientY);
    setPointed(target);
    if (target !== null && modes[target]?.status === "coming-soon") {
      setHover(null);
      return;
    }
    setHover(target);
  };

  /* The left half runs from the left edge to the cut, so to give it
     room the cut has to move RIGHT — away from it. The right half
     runs from the cut outwards, so its half of the trade is the
     mirror. Getting this backwards is invisible in code and obvious
     on screen: the half under the pointer shrinks. */
  const shift = hover === 0 ? slide : hover === 1 ? -slide : 0;

  const cut = {
    "--seam-top": `${SEAM_TOP + shift}%`,
    "--seam-bottom": `${SEAM_BOTTOM + shift}%`,
  } as CSSProperties;

  /* Which way the chevrons point: at the half under the pointer, or —
     once the pointer is in the dead band or has left — at the one that
     is locked. El apunte (`pointed`) cubre ambas mitades, jugable o
     no; el ensanche (`hover`) solo las jugables. */
  const locked = selected ? modes.findIndex((m) => m.id === selected) : -1;
  const pointing = pointed ?? (locked === -1 ? null : locked);

  return (
    <section
      className="split-hero"
      aria-label={t("game.modesAria")}
      ref={hero}
      style={cut}
      onPointerMove={track}
      onPointerLeave={() => {
        setHover(null);
        setPointed(null);
      }}
    >
      {modes.map((mode, i) => {
        const side = i === 0 ? "left" : "right";
        const comingSoon = mode.status === "coming-soon";
        const state = comingSoon
          ? "idle"
          : selected === mode.id
            ? "selected"
            : selected
              ? "dimmed"
              : "idle";
        const isLaunched = launched === mode.id;
        /* La cercanía para resaltar: la mitad bajo el puntero, sea
           jugable o no (`pointed`), no solo la reclamada (`hover`). */
        const d = pointed === null ? null : Math.abs(i - pointed);

        return (
          <article
            key={mode.id}
            data-side={side}
            data-state={state}
            data-availability={comingSoon ? "coming-soon" : undefined}
            data-multiplayer={mode.multiplayer ? "true" : undefined}
            data-near={d !== null && d <= 1 ? d : undefined}
            className="split-half"
          >
            {/* the whole half, for choosing. PLAY sits on top of it
                and stops the press from reaching here. */}
            <button
              type="button"
              onClick={() => onSelect(mode.id)}
              aria-pressed={selected === mode.id}
              disabled={comingSoon}
              className="split-hit"
            >
              <span className="sr-only">
                {comingSoon
                  ? t("game.comingSoonMode", { title: modeText(mode.id, "title") })
                  : t("game.selectMode", { title: modeText(mode.id, "title") })}
              </span>
            </button>

            {/* the scene, behind everything and never a target.
                La escena multijugador —dos naves con llamas y warp—
                pintaba solo mientras RACE era `coming-soon`; al
                volverla jugable se perdió. Ahora la decide el modo
                (`multiplayer`), no su disponibilidad. */}
            <div className="split-scene" aria-hidden="true">
              <Stars />
              {comingSoon || mode.multiplayer ? (
                <>
                  <WarpStars />
                  <div className="split-scene-lander split-scene-lander--lead">
                    <Lander className="h-full w-full" />
                    <div className="split-thrust">
                      <Thrust className="h-full w-full" />
                    </div>
                  </div>
                  <div className="split-scene-lander split-scene-lander--rival">
                    <Lander className="h-full w-full" />
                    <div className="split-thrust">
                      <Thrust className="h-full w-full" />
                    </div>
                  </div>
                </>
              ) : (
                <div className="split-scene-lander">
                  <Lander className="h-full w-full" />
                  <div className="split-thrust">
                    <Thrust className="h-full w-full" />
                  </div>
                </div>
              )}
              <Ridge variant={mode.variant} className="split-scene-ridge" />
            </div>

            <div className="split-face">
              <div className="split-meta">
                <span className="hud text-vector-mid">{modeText(mode.id, "index")}</span>
                <span className="hud text-vector-dim">
                  {comingSoon
                    ? t("game.comingSoon")
                    : isLaunched
                      ? t("game.modulePending")
                      : state === "selected"
                        ? t("game.locked")
                        : state === "dimmed"
                          ? t("game.standby")
                          : t("game.available")}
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
                <p className="split-kicker text-neon">{modeText(mode.id, "title")}</p>
                <p className="split-headline">
                  <span>{modeText(mode.id, "headline1")}</span>
                  <span>{modeText(mode.id, "headline2")}</span>
                </p>
              </div>
            </div>

            <div className="split-play">
              {comingSoon ? (
                /* El aviso no depende del puntero: `.split-play` está a
                   opacidad 0 hasta que la mitad se reclama, y esta
                   mitad nunca se reclama (ver `track`), así que el CSS
                   la mantiene visible siempre. */
                <span className="hud split-play-chip split-play-chip--soon">
                  {t("game.comingSoon")}
                </span>
              ) : isLaunched ? (
                <span className="hud split-play-chip">{t("game.modulePending")}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onPlay(mode.id)}
                  className="hud split-play-btn"
                >
                  {t("game.play")}
                </button>
              )}
            </div>
          </article>
        );
      })}

      {/* The seam itself. A band clipped to the same diagonal as the
          halves rather than an SVG line between two fixed points, so
          it is made of the same numbers the halves are and slides with
          them instead of being redrawn a frame behind. */}
      <div className="split-seam" aria-hidden="true" />

      {/* El cristal de la recreativa, lo último que se pinta. */}
      <div className="split-crt" aria-hidden="true" />

      {/* chevrons on the seam, and the cue that says there is more */}
      {/* They point into the half you are on, so they are a label for
          the cut rather than decoration: `>>> `towards TIME ATTACK reads
          as "this way", and the same three glyphs reversed read the
          other way. Flipped with a transform on the run rather than by
          swapping the characters, because the outer element is already
          carrying the translate that parks them on the seam and a
          second transform there would overwrite it. */}
      <div
        className="split-chevrons"
        data-dir={
          pointing === null ? "none" : pointing === 0 ? "left" : "right"
        }
        aria-hidden="true"
      >
        <span className="split-chevrons-run">
          <span>&gt;</span>
          <span>&gt;</span>
          <span>&gt;</span>
        </span>
      </div>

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
