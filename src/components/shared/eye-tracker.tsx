"use client";

import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { useSettings } from "@/components/settings/settings-provider";
import { useLanguage } from "@/components/i18n/language-provider";

/* ══ Eye tracker ═══════════════════════════════════════════
   A ball with two eyes that watches your cursor, wherever it is
   on the page.

   ── THE EYES ARE ON THE BALL, NOT IN FRONT OF IT ───────────
   The easy version slides two shapes toward the pointer, and it
   reads as stickers on a disc. Here each eye is a point on the
   sphere's surface: looking left turns the ball, so an eye
   travels along the curve, and the one heading for the rim
   moves less and narrows as it turns away from you while the
   other swings wide. That foreshortening is the whole trick —
   it is what makes a flat circle read as something round.

   One turn (yaw and pitch) is the state, sprung toward where
   the pointer is; both eyes are read off it, so they can never
   disagree. It relaxes back to facing you when the pointer
   leaves the window, and it blinks on its own now and then.

   Written straight to the DOM every frame, never through state:
   a pointer move is not a render. */

/* ── inlined from lab/spring ──────────────────────── */
/* ── one spring, for everything that settles ───────────────
   The maths was already on this bench twice, copied by hand:
   Humidity's wheel and Brightness's column both accumulate
   velocity toward a target, damp it, and snap when both the
   delta and the velocity fall under 0.02. Two copies is a
   coincidence; five would be a policy, so it comes out here
   before the elastic blocks are written against it.

   The two shipped copies are deliberately NOT refactored onto
   this. They work, they are tuned, and rewriting the innards
   of two live components to prove a point about duplication
   is how a good afternoon becomes a bad one. This is the one
   new code uses.

   Frames, not milliseconds. `dt` is expressed in sixtieths of
   a second and the damping is RAISED to it rather than
   multiplied by it, so a dropped frame decays the same amount
   of energy as the two frames it replaced. Multiplying is the
   version that makes a spring behave differently on a busy
   page, which is the hardest kind of bug to see.

   The loop parks itself the moment the value has settled.
   CLAUDE.md is not complimentary about the one permanent
   requestAnimationFrame already on this bench and there is no
   case for five more. */

/* Read once, the way the wheel and the pill nav do. A
   preference, not a live input. */
const stillness = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const R = 50; /* the ball's radius, in the 100-unit viewBox */

/* ── the eyes: a style, and where they rest ─────────────────
   A style is three numbers — a width, a height and a corner
   radius — and a GLYPH that turns them into an outline. Every eye
   is drawn from the same three, and the pair is always the same
   size: any difference in SIZE between the two is depth, worked
   out from the turn, never drawn in.

   The first three styles are rounded rectangles and nothing more,
   which is all they ever were. The rest are shapes the settings
   panel offers, and they take the same width and height for the
   same reason: a style narrowed for depth or squashed by a blink
   goes through one code path whatever it is drawn with.

   The face goes where you are: straight on, centred and level
   when you are on top of it, and it comes back to centre when
   the pointer leaves the window. */
type Eye = { w: number; h: number; r: number };
/** An eye's outline in eye-local units, for whatever width and height
    it is handed. A path rather than an element per style, so the
    per-frame write further down stays one attribute. */
type Glyph = (w: number, h: number, r: number) => string;
type Style = Eye & { glyph: Glyph; rule?: "evenodd" };

/* these are built by string, so the numbers are trimmed on the way
   rather than left to fill an attribute with fifteen decimals */
const n = (v: number) => `${Math.round(v * 100) / 100}`;

/* the rounded rectangle, and the corner it is drawn with: a scale
   would stretch the corner with the shape, which is the whole
   reason the size is written as a size. Clamped to half the
   shorter side, so a blink can never turn the corner inside out. */
const rrect: Glyph = (w, h, r) => {
  const c = Math.min(r, w / 2, h / 2);
  const x = w / 2;
  const y = h / 2;
  const a = `${n(c)} ${n(c)} 0 0 1`;
  return (
    `M${n(-x + c)} ${n(-y)}H${n(x - c)}` +
    `A${a} ${n(x)} ${n(-y + c)}V${n(y - c)}` +
    `A${a} ${n(x - c)} ${n(y)}H${n(-x + c)}` +
    `A${a} ${n(-x)} ${n(y - c)}V${n(-y + c)}` +
    `A${a} ${n(-x + c)} ${n(-y)}Z`
  );
};

/* a ring: two circles, the inner one punched back out of the outer
   one. The only style that needs a fill rule of its own. */
const ring: Glyph = (w, h) => {
  const o = Math.min(w, h) / 2;
  const c = (r: number) =>
    `M${n(-r)} 0A${n(r)} ${n(r)} 0 0 1 ${n(r)} 0A${n(r)} ${n(r)} 0 0 1 ${n(-r)} 0Z`;
  return c(o) + c(o * 0.52);
};

/* a heart. The one glyph that is taller than it is wide, because the
   point wants the room — and a blink squashes it, which is exactly
   what a squashed heart should do. */
const heart: Glyph = (w, h) => {
  const x = w / 2;
  const y = h / 2;
  const p = (a: number, b: number) => `${n(a * x)} ${n(b * y)}`;
  return (
    `M0 ${n(y)}` +
    `C${p(-0.45, 0.72)} ${p(-1, 0.34)} ${p(-1, -0.1)}` +
    `C${p(-1, -0.86)} ${p(-0.48, -0.92)} ${p(-0.24, -0.4)}` +
    `C${p(-0.1, -0.2)} ${p(-0.05, -0.1)} ${p(0, 0)}` +
    `C${p(0.05, -0.1)} ${p(0.1, -0.2)} ${p(0.24, -0.4)}` +
    `C${p(0.48, -0.92)} ${p(1, -0.86)} ${p(1, -0.1)}` +
    `C${p(1, 0.34)} ${p(0.45, 0.72)} 0 ${n(y)}Z`
  );
};

/* four points, four concave sides */
const sparkle: Glyph = (w, h) => {
  const x = w / 2;
  const y = h / 2;
  const k = 0.26;
  return (
    `M0 ${n(-y)}Q${n(k * x)} ${n(-k * y)} ${n(x)} 0` +
    `Q${n(k * x)} ${n(k * y)} 0 ${n(y)}` +
    `Q${n(-k * x)} ${n(k * y)} ${n(-x)} 0` +
    `Q${n(-k * x)} ${n(-k * y)} 0 ${n(-y)}Z`
  );
};

/* a rhombus */
const diamond: Glyph = (w, h) =>
  `M0 ${n(-h / 2)}L${n(w / 2)} 0L0 ${n(h / 2)}L${n(-w / 2)} 0Z`;

/* a five-point star, drawn as the polygon it is: the spline that
   softens the rest of the faces would only blur this one at the
   fifteen units across it is drawn */
const star: Glyph = (w, h) => {
  const m = Math.min(w, h);
  const r = m / 2;
  const p: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = ((i / 10) * 360 - 90) * (Math.PI / 180);
    const d = i % 2 ? 0.44 : 1;
    p.push(`${n(Math.cos(a) * r * d * (w / m))} ${n(Math.sin(a) * r * d)}`);
  }
  return `M${p.join("L")}Z`;
};

const STYLES: Record<string, Style> = {
  Slant: { w: 9, h: 15, r: 4.5, glyph: rrect },
  Dots: { w: 11, h: 11, r: 5.5, glyph: rrect },
  Squares: { w: 12, h: 12, r: 3.5, glyph: rrect },
  /* Slant on its side: the same three numbers the other way round, so the
     pair reads as a sleepy gaze rather than a lens stood on end — and
     neither of the two is mistakable for the dots or the squares, which
     is the whole job of having two rounded rectangles in a list */
  Almonds: { w: 15, h: 9, r: 4.5, glyph: rrect },
  Rings: { w: 14, h: 14, r: 0, glyph: ring, rule: "evenodd" },
  Hearts: { w: 15, h: 16, r: 0, glyph: heart },
  Sparkles: { w: 15, h: 15, r: 0, glyph: sparkle },
  Stars: { w: 15, h: 15, r: 0, glyph: star },
  Diamonds: { w: 13, h: 13, r: 0, glyph: diamond },
};
/* half the gap between the eyes, as a fraction of the radius */
const GAP = 0.19;
/* how far a look to a corner tilts the pair, in degrees at the
   rim — a glance up and right leans them back, like the logo */
const TILT = 64;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/* ── the body, in twelve shapes ──────────────────────────────
   The eyes are worked out on a sphere whatever the body is, so
   the turn reads the same on all of them; the body is only the
   outline they are clipped to. The cube is a soft square, the
   pill lies on its side — both keep the eyes' resting spot
   inside them.

   ── and every one of them is star-shaped about the centre ──
   The morph below reads a shape as one radius per angle, which
   only works while a ray out from the middle crosses the outline
   once. A lightning bolt or a cat's ear breaks that, so those are
   not here: the new shapes are drawn to stay inside the rule
   rather than checked afterwards. Everything also has to hold
   together at the 26px the dock draws the mark, which is why a
   star is a soft star and a heart carries a point rather than a
   pair of lobes you cannot see. */
const SHAPES: Record<string, string> = {
  /* a smaller circle — the same area as the hexagon, so the mark can
     change between the two without appearing to grow. This, and the
     cube below it, are what a shape name that is not in the map falls
     back to; a shape that is not offered is not in the map either. */
  Circle: "M50 7 A43 43 0 1 1 49.99 7 Z",
  Cube: "M30 6 H70 A24 24 0 0 1 94 30 V70 A24 24 0 0 1 70 94 H30 A24 24 0 0 1 6 70 V30 A24 24 0 0 1 30 6 Z",
  Pill: "M34 17 H66 A33 33 0 0 1 66 83 H34 A33 33 0 0 1 34 17 Z",
  /* six sides with softened corners: stood on a point, and lying
     on a flat side */
  Hexagon: "M59.53 8.50 L81.18 21.00 Q90.70 26.50 90.70 37.50 L90.70 62.50 Q90.70 73.50 81.18 79.00 L59.53 91.50 Q50.00 97.00 40.47 91.50 L18.82 79.00 Q9.30 73.50 9.30 62.50 L9.30 37.50 Q9.30 26.50 18.82 21.00 L40.47 8.50 Q50.00 3.00 59.53 8.50 Z",
  "Hex flat": "M91.50 59.53 L79.00 81.18 Q73.50 90.70 62.50 90.70 L37.50 90.70 Q26.50 90.70 21.00 81.18 L8.50 59.53 Q3.00 50.00 8.50 40.47 L21.00 18.82 Q26.50 9.30 37.50 9.30 L62.50 9.30 Q73.50 9.30 79.00 18.82 L91.50 40.47 Q97.00 50.00 91.50 59.53 Z",
  /* five points, rounded off at the tips: drawn sharp it reads as
     a sticker. The valleys between them sit at 27 rather than the
     21 a pointy star wants, because the eyes travel out to the
     ball's rim and a valley that deep is narrower than an eye —
     the pair would be clipped out of the shape entirely. Fatter
     points, and there is a face left to look out of. */
  Star: "M50.00 1.00 C55.29 1.00 58.10 22.51 65.87 28.16 C73.64 33.80 94.97 29.83 96.60 34.86 C98.24 39.89 78.65 49.21 75.68 58.34 C72.71 67.47 83.08 86.53 78.80 89.64 C74.52 92.75 59.60 77.00 50.00 77.00 C40.40 77.00 25.48 92.75 21.20 89.64 C16.92 86.53 27.29 67.47 24.32 58.34 C21.35 49.21 1.76 39.89 3.40 34.86 C5.03 29.83 26.36 33.80 34.13 28.16 C41.90 22.51 44.71 1.00 50.00 1.00 Z",
  /* a heart, and the only shape here with a corner sharp enough to
     need a word for it */
  Heart: "M50.00 92.00 C32.00 77.00 8.00 60.00 8.00 38.00 C8.00 16.00 29.00 6.00 40.00 18.00 C45.00 23.00 48.00 28.00 50.00 33.00 C52.00 28.00 55.00 23.00 60.00 18.00 C71.00 6.00 92.00 16.00 92.00 38.00 C92.00 60.00 68.00 77.00 50.00 92.00 Z",
  /* six petals. The valleys between them sit at 30: shallow enough
     to be a flower rather than a gear, and deep enough for the
     spline not to fill them in, and — the same reason as the star's
     — wide enough to still hold an eye when the pair turns that
     way. */
  Flower: "M50.00 5.00 C55.00 5.00 58.50 20.27 65.00 24.02 C71.50 27.77 86.47 23.17 88.97 27.50 C91.47 31.83 80.00 42.50 80.00 50.00 C80.00 57.50 91.47 68.17 88.97 72.50 C86.47 76.83 71.50 72.23 65.00 75.98 C58.50 79.73 55.00 95.00 50.00 95.00 C45.00 95.00 41.50 79.73 35.00 75.98 C28.50 72.23 13.53 76.83 11.03 72.50 C8.53 68.17 20.00 57.50 20.00 50.00 C20.00 42.50 8.53 31.83 11.03 27.50 C13.53 23.17 28.50 27.77 35.00 24.02 C41.50 20.27 45.00 5.00 50.00 5.00 Z",
  /* twelve shallow rays: a sun, and as round as anything here */
  Sun: "M62.68 2.67 C65.24 3.36 67.75 12.91 70.50 14.49 C73.25 16.08 82.77 13.48 84.65 15.35 C86.52 17.23 83.92 26.75 85.51 29.50 C87.09 32.25 96.64 34.76 97.33 37.32 C98.02 39.88 91.00 46.83 91.00 50.00 C91.00 53.17 98.02 60.12 97.33 62.68 C96.64 65.24 87.09 67.75 85.51 70.50 C83.92 73.25 86.52 82.77 84.65 84.65 C82.77 86.52 73.25 83.92 70.50 85.51 C67.75 87.09 65.24 96.64 62.68 97.33 C60.12 98.02 53.17 91.00 50.00 91.00 C46.83 91.00 39.88 98.02 37.32 97.33 C34.76 96.64 32.25 87.09 29.50 85.51 C26.75 83.92 17.23 86.52 15.35 84.65 C13.48 82.77 16.08 73.25 14.49 70.50 C12.91 67.75 3.36 65.24 2.67 62.68 C1.98 60.12 9.00 53.17 9.00 50.00 C9.00 46.83 1.98 39.88 2.67 37.32 C3.36 34.76 12.91 32.25 14.49 29.50 C16.08 26.75 13.48 17.23 15.35 15.35 C17.23 13.48 26.75 16.08 29.50 14.49 C32.25 12.91 34.76 3.36 37.32 2.67 C39.88 1.98 46.83 9.00 50.00 9.00 C53.17 9.00 60.12 1.98 62.68 2.67 Z",
  /* a diamond, soft at the points: the cube turned on its corner,
     with the corners taken off so it is not a spike at 26px */
  Diamond: "M50.00 1.00 C58.17 1.00 99.00 41.83 99.00 50.00 C99.00 58.17 58.17 99.00 50.00 99.00 C41.83 99.00 1.00 58.17 1.00 50.00 C1.00 41.83 41.83 1.00 50.00 1.00 Z",
  /* an egg, standing up: an oval that is not a circle, which is a
     harder thing to tell apart than it sounds until it is next to
     one */
  Egg: "M50.00 2.00 C57.33 2.00 66.00 6.67 72.00 12.00 C78.00 17.33 82.50 26.00 86.00 34.00 C89.50 42.00 92.67 52.33 93.00 60.00 C93.33 67.67 91.83 74.50 88.00 80.00 C84.17 85.50 76.33 90.17 70.00 93.00 C63.67 95.83 56.67 97.00 50.00 97.00 C43.33 97.00 36.33 95.83 30.00 93.00 C23.67 90.17 15.83 85.50 12.00 80.00 C8.17 74.50 6.67 67.67 7.00 60.00 C7.33 52.33 10.50 42.00 14.00 34.00 C17.50 26.00 22.00 17.33 28.00 12.00 C34.00 6.67 42.67 2.00 50.00 2.00 Z",
  /* a ghost, which is the one shape here that is a character rather
     than a face. The hem is three scallops rather than the four a
     ghost is usually drawn with: a fourth is one pair of points too
     many for the outline to stay single-valued. */
  Ghost: "M50.00 5.00 C55.37 5.00 68.57 8.62 73.00 12.00 C77.43 15.38 86.02 28.17 88.00 34.00 C89.98 39.83 91.05 56.75 90.00 62.00 C88.95 67.25 81.80 78.07 79.00 79.00 C76.20 79.93 69.03 70.00 66.00 70.00 C62.97 70.00 56.03 79.00 53.00 79.00 C49.97 79.00 43.03 70.00 40.00 70.00 C36.97 70.00 30.03 79.00 27.00 79.00 C23.97 79.00 15.98 71.98 14.00 70.00 C12.02 68.02 10.23 66.20 10.00 62.00 C9.77 57.80 10.02 39.83 12.00 34.00 C13.98 28.17 22.57 15.38 27.00 12.00 C31.43 8.62 44.63 5.00 50.00 5.00 Z",
};

/* ── morphing between shapes ────────────────────────────────
   The shapes are written as different kinds of path — arcs for
   the ball and the pill, lines and curves for the hexagon — so
   they cannot be tweened as they are. Each is read instead as
   its distance from the centre at a set of evenly spaced angles
   (they are all star-shaped about the centre, so a ray from the
   middle crosses each edge once), and a morph is those distances
   eased from one set to the other and drawn back out as a path.
   Measured once per shape, off the browser's own hit-testing,
   and kept. */
const RAYS = 120;
const radii = new Map<string, number[]>();

function measure(shape: string): number[] {
  const hit = radii.get(shape);
  if (hit) return hit;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", SHAPES[shape] ?? SHAPES.Cube);
  svg.appendChild(path);
  document.body.appendChild(svg);
  const pt = svg.createSVGPoint();
  const out: number[] = [];
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2 - Math.PI / 2;
    let lo = 0, hi = 60;
    for (let k = 0; k < 16; k++) {
      const mid = (lo + hi) / 2;
      pt.x = 50 + Math.cos(a) * mid;
      pt.y = 50 + Math.sin(a) * mid;
      if (path.isPointInFill(pt)) lo = mid; else hi = mid;
    }
    out.push(lo);
  }
  svg.remove();
  radii.set(shape, out);
  return out;
}

function outline(r: number[]): string {
  let d = "";
  r.forEach((v, i) => {
    const a = (i / r.length) * Math.PI * 2 - Math.PI / 2;
    d += `${i ? "L" : "M"}${(50 + Math.cos(a) * v).toFixed(2)} ${(50 + Math.sin(a) * v).toFixed(2)}`;
  });  return d + "Z";
}

/* the shape's own radius in the direction of an angle. The rays are
   the same ones measured() casts and outline() draws back, spaced
   evenly from straight up, so the angle is a straight index into
   them — and it is read between two of them, not snapped to one,
   or an eye travelling round would step in 3-degree jumps. */
function radiusAt(r: number[], a: number): number {
  const n = r.length;
  const f = ((a + Math.PI / 2) / (Math.PI * 2)) * n;
  const i = Math.floor(f);
  /* wrapped both ways: an angle of -PI gives a negative index, and
     JS leaves the sign on a remainder */
  const at = (k: number) => r[((k % n) + n) % n];
  const lo = at(i);
  return lo + (at(i + 1) - lo) * (f - i);
}

export function Watcher({
  /* how far the ball turns toward the pointer, 0..100 */
  follow = 60,
  /* how much the turn overshoots and settles, 0..100 */
  bounce = 30,
  size = 100,
  frameSize = 200,
  shape = "Cube",
  eyes: look = "Slant",
  /* the eyes' size against the body; a small mark wants them
     bigger than a big one does to read at all */
  eyeScale = 1,
  /* the eyes' width on its own, for a thinner or fuller stroke */
  eyeWidth = 1,
  /* how round the eyes' corners are, 1 fully round; below 1 they
     start to square off */
  eyeRound = 1,
  /* the eyes' height on its own */
  eyeHeight = 1,
  /* a mark rather than a toy: it ignores the pointer, looks
     straight ahead, glances somewhere every five seconds and
     blinks every two */
  idle = false,
  /* what it reaches for, rather than only itself. Bencho's default
     is the card it sits in; here that is the header bar, or the
     watcher itself if it is not in one. */
  within,
  /* how far off its own centre the pointer may be and still count
     as near, in pixels. The look BUILDS across this distance: at
     a tenth of it the face has barely turned, at its far end it is
     looking straight at you. Left out, it is measured off the
     frame — but off its SHORT side, which is right for a square
     and wrong for a bar: a header is five hundred wide and eighty
     tall, so the short side hands back sixty pixels and the eyes
     are at full deflection a thumb away, which is no range at all.
     A wide frame wants the number written down. */
  reach,
}: {
  follow?: number;
  bounce?: number;
  size?: number;
  frameSize?: number;
  shape?: string;
  eyes?: string;
  eyeScale?: number;
  eyeWidth?: number;
  eyeRound?: number;
  eyeHeight?: number;
  idle?: boolean;
  within?: string;
  reach?: number;
} = {}) {
  const { t } = useLanguage();
  const { reduceMotion } = useSettings();
  /* the system's own preference, or this project's switch in
     /settings — same signal, two dials, and the watcher's is
     the one on the page */
  const still = stillness() || reduceMotion;
  const box = useRef<HTMLDivElement>(null);
  const eyes = useRef<(SVGGElement | null)[]>([]);
  /* Bencho assigns these two during render. The React compiler's lint
     rules call that out, and rightly: a render is not a place to write
     state you are about to read. A layout effect lands before paint
     and before the rAF loop starts, so the first frame already sees
     the current props. */
  const knobs = useRef({ follow, bounce, eyeScale });
  const base = STYLES[look] ?? STYLES.Slant;
  const eye = {
    w: base.w * eyeScale * eyeWidth,
    h: base.h * eyeScale * eyeHeight,
    r: base.r * eyeScale * eyeWidth * eyeRound,
    glyph: base.glyph,
  };
  const eyeNow = useRef(eye);
  /* the outline as it stands: the morph below eases it between two
     shapes, and the eyes stop against it so that neither one is
     ever clipped out of the shape it is drawn on */
  const bodyEl = useRef<SVGPathElement>(null);
  const clipEl = useRef<SVGPathElement>(null);
  const shown = useRef<number[] | null>(null);
  const from = useRef(shape);

  useLayoutEffect(() => {
    knobs.current = { follow, bounce, eyeScale };
    eyeNow.current = eye;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    /* where the face is on the ball (fractions of the radius),
       its speed, and where it is heading — one spring on a point,
       read as a turn when the eyes are drawn */
    const t = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };
    let raf = 0;
    let prev = 0;
    let blink = 0;
    /* desincronizado a propósito: varias instancias montan en el
       mismo frame, y con un primer parpadeo fijo parpadearían al
       unísono como un coro en vez de como una fila de individuos */
    let nextBlink = performance.now() + 800 + Math.random() * 2600;

    const draw = (now: number) => {
      /* a blink is 160ms down and up, as a squash on each eye */
      let lid = 1;
      if (now > nextBlink) {
        blink = now;
        nextBlink = now + (idle ? 2000 : 2600 + Math.random() * 3200);
      }
      const since = now - blink;
      if (since < 160) lid = 1 - 0.9 * Math.sin((since / 160) * Math.PI);

      /* the turn that brings the front of the ball to the face's
         spot: yaw about the vertical, pitch about the horizontal */
      const as = (v: number) => Math.asin(clamp(v, -0.92, 0.92));
      const yaw = as(t.x);
      const pitch = -as(t.y);
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      /* the pair leans with a diagonal look and stands level on
         the axes: up-right and down-left lean one way, the other
         two the other, nothing straight on */
      const tilt = TILT * t.x * t.y;
      /* bigger eyes stand a little further apart */
      const g0 = GAP * Math.max(1, knobs.current.eyeScale * 0.8);

      /* ── the eyes stop at the shape, not at the ball ─────────
         A full turn carries an eye out to radius 47, but the
         outline it is clipped to is not a circle — a star's valley
         is at 27, a heart's notch at 17 — and an eye that far out
         is sliced off by the clip and gone. The outline already
         carries one radius per ray, measured above for the morph,
         so the pair is drawn in until the outer eye's own edge
         reaches the edge that is really there: it runs out of face
         at the valley and waits there, which is what an eye does.

         ONE factor for both, and the gap between them survives it.
         Each on its own limit would slide them together as the pull
         grew, and at a hard look right they would land on the same
         spot and read as one eye. */
      const e0 = eyeNow.current;
      const skin = shown.current;
      const p = [-g0, g0].map((x0) => {
        /* the eye as a point on the unit sphere, either side of
           the front, turned with the ball */
        const z0 = Math.sqrt(1 - x0 * x0);
        const x1 = x0 * cy + z0 * sy;
        const z1 = -x0 * sy + z0 * cy;
        const y2 = -z1 * sp;
        const z2 = z1 * cp;
        /* depth: the eye nearer the rim is further from you, so it
           is smaller all over and narrower still across the turn */
        const near = clamp(z2, 0, 1);
        const k = 0.45 + 0.55 * near;
        const sx = k * (0.7 + 0.3 * near);
        return {
          x: x1 * R,
          y: y2 * R,
          z: z2,
          /* ── the size is written as a size, never as a scale ──
             A scale stretches the corner with the shape: an eye
             narrowed for depth or squashed by a blink had elliptical
             corners, rounder on one side than the other. The glyph is
             handed the width and the height and draws the outline it
             wants, so every corner is still the corner the style
             asked for, clamped inside its own box. */
          w: e0.w * sx,
          h: Math.max(0.6, e0.h * k * lid),
        };
      });

      let pull = 1;
      if (skin) {
        for (const e of p) {
          const d = Math.hypot(e.x, e.y);
          if (d < 0.01) continue;
          const a = Math.atan2(e.y, e.x);
          /* this eye's own corner, in the direction it is looking —
             its far corners swing much wider than its near ones, and
             it is the wide one that would cross the outline */
          const corner = (e.w * Math.abs(Math.cos(a)) + e.h * Math.abs(Math.sin(a))) / 2;
          /* the last unit is left as a hair of daylight, so a
             foreshortened eye is not shaved by the clip */
          pull = Math.min(pull, Math.max(0, radiusAt(skin, a) - corner - 1) / d);
        }
      }

      p.forEach((e, i) => {
        const g = eyes.current[i];
        if (!g) return;
        const path = g.firstElementChild as SVGPathElement | null;
        path?.setAttribute("d", e0.glyph(e.w, e.h, e0.r));
        g.setAttribute(
          "transform",
          `translate(${(50 + e.x * pull).toFixed(2)} ${(50 + e.y * pull).toFixed(2)}) rotate(${tilt.toFixed(2)})`,
        );
        g.style.opacity = e.z < 0.05 ? "0" : "1";
      });
    };

    const tick = (now: number) => {
      const dt = prev ? Math.min(2.5, (now - prev) / 16.67) : 1;
      prev = now;
      if (still) {
        t.x = t.tx;
        t.y = t.ty;
      } else {
        /* one spring for both axes; Bounce loosens the damping */
        const k = 0.06;
        const d = 0.34 - (clamp(knobs.current.bounce, 0, 100) / 100) * 0.22;
        t.vx += ((t.tx - t.x) * k - t.vx * d) * dt;
        t.vy += ((t.ty - t.y) * k - t.vy * d) * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
      }
      draw(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    /* ── the face goes where you are ──────────────────────────
       A spot out along the pointer's direction, further the
       further away you are — so on top of it the face is dead
       centre, and off in a corner it is out by that corner's
       rim, turned, one eye smaller and the pair leaning. */
    /* ── only while you are in its card ─────────────────────
       It watches the pointer while the pointer is inside the
       card, stage or board it sits in, and faces front again the
       moment you leave — a wall of these all turning after a
       cursor crossing the page read as noise. The reach is
       measured against that card, so the eyes arrive at the rim
       as you arrive at its edge. */
    const frame =
      (within ? el.closest<HTMLElement>(within) : null) ??
      el.closest<HTMLElement>(".gdock-frame") ??
      el;
    const aim = (e: PointerEvent) => {
      const f = frame.getBoundingClientRect();
      if (e.clientX < f.left || e.clientX > f.right || e.clientY < f.top || e.clientY > f.bottom) {
        t.tx = 0;
        t.ty = 0;
        return;
      }
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      /* the distance the look is spread over, written out when
         there is a number for it and taken from the frame's short
         side otherwise — see `reach` above */
      const span = reach ?? Math.max(60, Math.min(f.width, f.height) * 0.28);
      const far = Math.min(0.85, Math.tanh(d / span) * (clamp(knobs.current.follow, 0, 100) / 100) * 1.5);
      t.tx = (dx / d) * far;
      t.ty = (dy / d) * far;
    };
    const rest = () => { t.tx = 0; t.ty = 0; };

    /* ── idle: straight ahead, and now and then a glance ──────
       Cada instancia vive en sus propios tiempos: el instante del
       primer vistazo, cuánto lo aguanta y cada cuánto repite son
       aleatorios, así que una fila de watchers no mira a la vez ni
       al mismo sitio — cada muñequito va a lo suyo. */
    if (idle) {
      let glance = 0;
      const look = () => {
        const a = Math.random() * Math.PI * 2;
        const far = 0.45 + Math.random() * 0.25;
        t.tx = Math.cos(a) * far;
        t.ty = Math.sin(a) * far;
        const hold = 600 + Math.random() * 900;
        glance = window.setTimeout(() => {
          rest();
          glance = window.setTimeout(look, 2800 + Math.random() * 4200);
        }, hold);
      };
      glance = window.setTimeout(look, 1200 + Math.random() * 5200);
      return () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(glance);
      };
    }

    window.addEventListener("pointermove", aim, { passive: true });
    document.documentElement.addEventListener("pointerleave", rest);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", aim);
      document.documentElement.removeEventListener("pointerleave", rest);
    };
  }, [still, idle, within, reach]);

  const s = clamp(size, 16, 180);
  const body = SHAPES[shape] ?? SHAPES.Cube;
  const clip = `eyt-clip-${useId().replace(/:/g, "")}`;

  /* ── a change of shape is a morph, not a swap ─────────────
     The first shape is drawn from its own path; every change
     after that eases the outline across in about half a second,
     with a little overshoot so it lands. Both the body and the
     clip the eyes sit in are written each frame. */
  useLayoutEffect(() => {
    const end = measure(shape);
    if (from.current === shape) {
      /* the first shape never morphs from anything, but the eyes
         still need its outline to stop against */
      if (!shown.current) shown.current = end;
      return;
    }
    const start = shown.current ?? measure(from.current);
    from.current = shape;
    if (still) {
      shown.current = end;
      const d = outline(end);
      bodyEl.current?.setAttribute("d", d);
      clipEl.current?.setAttribute("d", d);
      return;
    }
    const t0 = performance.now();
    const ms = 520;
    let raf = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / ms);
      /* ease out with a touch of overshoot */
      const c = 1.3;
      const e = 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
      const r = start.map((a, i) => a + (end[i] - a) * e);
      shown.current = r;
      const d = outline(r);
      bodyEl.current?.setAttribute("d", d);
      clipEl.current?.setAttribute("d", d);
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [shape, still]);
  return (
    <div
      className="eyt grid place-items-center"
      ref={box}
      style={{ "--eyt-size": `${s}px`, width: frameSize, height: frameSize } as React.CSSProperties}
      role="img"
      aria-label={t("eye.aria")}
    >
      <svg className="eyt-ball overflow-visible" style={{ width: s, height: s, display: "block" }} viewBox="0 0 100 100">
        <defs>
          <clipPath id={clip}>
            <path ref={clipEl} d={body} />
          </clipPath>
        </defs>
        {/* Bencho renders `shown.current` here so that a morph appears to
            start from the shape it is leaving. That reads a ref during
            render, which the compiler's rules disallow — and it turns out
            to be unnecessary: the layout effect below starts the morph, and
            its first animation frame runs before the next paint, writing
            the interpolated outline over whatever React committed. With the
            motion switched off the same effect writes the end shape outright.
            So the rendered path is the shape's own, and the animation owns
            the frames in between. */}
        <path ref={bodyEl} className="eyt-body" d={body} />
        <g clipPath={`url(#${clip})`}>
        {[0, 1].map((i) => (
          <g key={i} ref={(el) => { eyes.current[i] = el; }}>
            <path
              className="eyt-eye"
              fillRule={base.rule}
              d={eye.glyph(eye.w, eye.h, eye.r)}
            />
          </g>
        ))}
        </g>
      </svg>
    </div>
  );
}

/* ── the marks themselves, still ───────────────────────────
   The settings panel is a grid of these. A shape you can see is
   a shape you can pick, and a dozen names in a dozen buttons
   is not a choice, it is a list — so each button carries the
   outline it turns the watcher into, at the size it is written
   at, in the colour the button is already in.

   Both are drawn once and never touched again: no spring, no
   pointer, no clip. Just the geometry, so that the geometry
   only ever has one home. */
export function ShapeMark({ shape, className }: { shape: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <path d={SHAPES[shape] ?? SHAPES.Cube} fill="currentColor" />
    </svg>
  );
}

export function EyeMark({ look, className }: { look: string; className?: string }) {
  const s = STYLES[look] ?? STYLES.Slant;
  const d = s.glyph(s.w, s.h, s.r);
  const off = GAP * R;
  /* the square the pair fills, so the panel does not have to know
     either the gap or how wide the style is drawn */
  const box = off + s.w / 2;

  return (
    <svg
      viewBox={`${-box} ${-box} ${box * 2} ${box * 2}`}
      aria-hidden="true"
      className={className}
    >
      {[-off, off].map((x) => (
        <path key={x} d={d} fill="currentColor" fillRule={s.rule} transform={`translate(${x} 0)`} />
      ))}
    </svg>
  );
}
