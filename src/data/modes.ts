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
  /* Escena del split hero: los modos multijugador pintan las DOS
     naves con llamas y el campo de warp —la estética de carrera que
     traía el coming-soon—, aunque ya estén disponibles. Los de un
     jugador, una nave. */
  multiplayer?: boolean;
  /* What the player can do with the mode right now. `coming-soon`
     keeps the half on screen (the split hero is a composition, not a
     list — pulling the right side out would leave a hole) but takes
     the PLAY away and says so, instead of launching a game that is
     not finished. */
  status?: "available" | "coming-soon";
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
    title: "RACE",
    headline: ["SAME SURFACE", "ONE CRASH ENDS IT"],
    blurb:
      "Two pilots, one terrain. Land clean to pull ahead — one explosion and the race is lost.",
    variant: "plateau",
    multiplayer: true,
  },
];
