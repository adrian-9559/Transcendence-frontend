export type LeaderboardEntry = {
  pilot: string;
  mode: "ENDLESS" | "TIME ATTACK";
  score: number;
  landings: number;
  flightTime: string;
};

export const leaderboard: LeaderboardEntry[] = [
  { pilot: "VOID_WALKER", mode: "ENDLESS", score: 18720, landings: 62, flightTime: "2:41:08" },
  { pilot: "APOGEE_9", mode: "TIME ATTACK", score: 16480, landings: 118, flightTime: "1:12:44" },
  { pilot: "LOW_G", mode: "ENDLESS", score: 15210, landings: 55, flightTime: "2:28:31" },
  { pilot: "REGOLITH", mode: "TIME ATTACK", score: 13940, landings: 104, flightTime: "0:58:19" },
  { pilot: "SIILVEE", mode: "ENDLESS", score: 12180, landings: 49, flightTime: "1:56:02" },
  { pilot: "MARE_TRACK", mode: "TIME ATTACK", score: 11430, landings: 96, flightTime: "0:47:55" },
  { pilot: "CRATER_07", mode: "ENDLESS", score: 9870, landings: 41, flightTime: "1:33:47" },
  { pilot: "FUEL_LOW", mode: "TIME ATTACK", score: 9120, landings: 88, flightTime: "0:44:12" },
  { pilot: "PILOT_001", mode: "ENDLESS", score: 1240, landings: 31, flightTime: "0:18:42" },
  { pilot: "NOVA_TAIL", mode: "ENDLESS", score: 860, landings: 22, flightTime: "0:11:09" },
];
