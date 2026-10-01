/* ══ lab ═════════════════════════════════════════════════════
   Mock data for the /lab layout proposals, and nothing else. These
   are throwaway screens whose whole job is to be looked at, so the
   numbers are invented but they are invented to be plausible: a
   leaderboard with a name at the top and a gap where you would sit,
   a mode you have played a lot of and one you have barely touched.

   Kept out of `data/modes.ts` on purpose. That file is the real
   content and a prototype should not be able to change what the game
   thinks its modes are. */

export type LabMode = {
  id: string;
  index: string;
  title: string;
  /* one line, no sentence: this is a launcher, not a brochure */
  pitch: string;
  /* what the player has actually done, which is the thing a launcher
     should be reporting and almost never does */
  plays: number;
  best: string;
  lastPlayed: string;
  accent: string;
  variant: "peak" | "plateau";
};

export const labShip = {
  name: "KESTREL-9",
  class: "LANDER / INTERCEPTOR",
  hull: 74,
  fuel: 61,
  crew: 1,
};

export const labModes: LabMode[] = [
  {
    id: "descent",
    index: "MODE 01",
    title: "DESCENT",
    pitch: "AUTONOMOUS LANDING",
    plays: 128,
    best: "00:41.2",
    lastPlayed: "2 H AGO",
    accent: "var(--color-neon)",
    variant: "peak",
  },
  {
    id: "intercept",
    index: "MODE 02",
    title: "INTERCEPT",
    pitch: "AIR TO AIR PURSUIT",
    plays: 6,
    best: "02:58.9",
    lastPlayed: "9 D AGO",
    accent: "var(--color-neon-soft)",
    variant: "plateau",
  },
];

export const labRuns = [
  { rank: 1, pilot: "V. OKONKWO", ship: "HALCYON", score: "18 940", you: false },
  { rank: 2, pilot: "M. REYES", ship: "KESTREL-9", score: "17 210", you: false },
  { rank: 3, pilot: "SOLO", ship: "KESTREL-9", score: "15 870", you: true },
  { rank: 4, pilot: "A. DIALLO", ship: "WREN", score: "14 002", you: false },
];

export const labChat = [
  { who: "V. OKONKWO", line: "who's farming descent right now", tone: "dim" as const },
  { who: "M. REYES", line: "me, 41.2 if that holds", tone: "dim" as const },
  { who: "A. DIALLO", line: "wind shear on 3 again, watch the left leg", tone: "dim" as const },
  { who: "YOU", line: "trying intercept, 6th attempt", tone: "you" as const },
];

/* A stand-in for the art of the ship itself, drawn in the same idiom
   as the rest of the vector scene: hairlines, no fills, no gradients.
   The proposals differ in LAYOUT and this is deliberately the same
   drawing in all three, so the comparison is not contaminated by one
   concept happening to get a nicer ship. */
export function Ship({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 92" className={className} fill="none" aria-hidden="true">
      {/* hull */}
      <path
        d="M22 52 L52 34 L92 40 L98 52 L60 62 Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      {/* canopy */}
      <path d="M56 36 L70 39 L68 48 L56 47 Z" stroke="currentColor" strokeWidth="1.2" />
      {/* wing */}
      <path d="M38 50 L58 58 L30 66 L24 62 Z" stroke="currentColor" strokeWidth="1.1" />
      {/* engine bell */}
      <path d="M98 50 L112 44 L110 56 Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M112 47 L120 50 L112 53" stroke="currentColor" strokeWidth="1" />
      {/* legs */}
      <path d="M40 60 L34 76 L26 76" stroke="currentColor" strokeWidth="1" />
      <path d="M64 62 L66 78 L58 78" stroke="currentColor" strokeWidth="1" />
      {/* antenna */}
      <path d="M84 40 L90 26" stroke="currentColor" strokeWidth="0.9" />
      <circle cx="90" cy="24" r="1.6" fill="currentColor" />
    </svg>
  );
}
