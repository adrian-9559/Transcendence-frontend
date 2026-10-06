export type Mode = {
  id: string;
  index: string;
  title: string;
  /* The two lines the split hero sets in white under the mode's own
     name. The blurb is a sentence and reads at body size; this is a
     headline, so it is short enough to set large and break where it
     should. */
  headline: [string, string];
  blurb: string;
  variant: "peak" | "plateau";
};

export const modes: Mode[] = [
  {
    id: "endless",
    index: "MODE 01",
    title: "ENDLESS",
    headline: ["ONE SURFACE", "ONE FUEL TANK"],
    blurb:
      "One surface, one fuel tank, no timer. Land it and the next descent starts higher.",
    variant: "peak",
  },
  {
    id: "time-attack",
    index: "MODE 02",
    title: "TIME ATTACK",
    headline: ["A FIXED WINDOW", "NO SECOND GIVEN"],
    blurb:
      "A fixed window from release to touchdown. Every second spent correcting is a second lost.",
    variant: "plateau",
  },
];
