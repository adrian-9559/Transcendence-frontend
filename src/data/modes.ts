export type Mode = {
  id: string;
  index: string;
  title: string;
  blurb: string;
  variant: "peak" | "plateau";
};

export const modes: Mode[] = [
  {
    id: "endless",
    index: "MODE 01",
    title: "ENDLESS",
    blurb:
      "One surface, one fuel tank, no timer. Land it and the next descent starts higher.",
    variant: "peak",
  },
  {
    id: "time-attack",
    index: "MODE 02",
    title: "TIME ATTACK",
    blurb:
      "A fixed window from release to touchdown. Every second spent correcting is a second lost.",
    variant: "plateau",
  },
];
