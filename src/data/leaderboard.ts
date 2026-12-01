import type { PilotAvatar } from "@/data/eye";
import type { ThemeId } from "@/data/themes";

export type LeaderboardEntry = {
  pilot: string;
  mode: "ENDLESS" | "TIME ATTACK";
  score: number;
  landings: number;
  flightTime: string;
  /* La cara de la fila: forma, ojos y —cuando lo tiene— acento propio.
     En el mock van a mano; en real vienen del backend con la fila
     (`avatar_shape`, `avatar_eyes`, tema) y quien pinta normaliza con
     `readPilotAvatar`/`isThemeId`, así que un dato raro enseña el
     avatar por defecto y no rompe la tabla. */
  avatar: PilotAvatar;
  hue: ThemeId | null;
  avatarUrl?: string | null;
};

export const leaderboard: LeaderboardEntry[] = [
  { pilot: "VOID_WALKER", mode: "ENDLESS", score: 18720, landings: 62, flightTime: "2:41:08", avatar: { shape: "Ghost", eyes: "Sparkles" }, hue: "violet" },
  { pilot: "APOGEE_9", mode: "TIME ATTACK", score: 16480, landings: 118, flightTime: "1:12:44", avatar: { shape: "Star", eyes: "Dots" }, hue: "amber" },
  { pilot: "LOW_G", mode: "ENDLESS", score: 15210, landings: 55, flightTime: "2:28:31", avatar: { shape: "Circle", eyes: "Slant" }, hue: "cyan" },
  { pilot: "REGOLITH", mode: "TIME ATTACK", score: 13940, landings: 104, flightTime: "0:58:19", avatar: { shape: "Cube", eyes: "Squares" }, hue: null },
  { pilot: "SIILVEE", mode: "ENDLESS", score: 12180, landings: 49, flightTime: "1:56:02", avatar: { shape: "Diamond", eyes: "Diamonds" }, hue: "magenta" },
  { pilot: "MARE_TRACK", mode: "TIME ATTACK", score: 11430, landings: 96, flightTime: "0:47:55", avatar: { shape: "Hexagon", eyes: "Rings" }, hue: "lime" },
  { pilot: "CRATER_07", mode: "ENDLESS", score: 9870, landings: 41, flightTime: "1:33:47", avatar: { shape: "Egg", eyes: "Almonds" }, hue: "crimson" },
  { pilot: "FUEL_LOW", mode: "TIME ATTACK", score: 9120, landings: 88, flightTime: "0:44:12", avatar: { shape: "Pill", eyes: "Hearts" }, hue: null },
  { pilot: "DUST_OFF", mode: "TIME ATTACK", score: 8200, landings: 73, flightTime: "0:39:11", avatar: { shape: "Sun", eyes: "Sparkles" }, hue: "amber" },
  { pilot: "TRANQUILITY", mode: "ENDLESS", score: 5400, landings: 28, flightTime: "0:52:03", avatar: { shape: "Heart", eyes: "Hearts" }, hue: "magenta" },
  { pilot: "KEPLER_5", mode: "TIME ATTACK", score: 3210, landings: 44, flightTime: "1:05:37", avatar: { shape: "Hex flat", eyes: "Rings" }, hue: "lime" },
  { pilot: "PILOT_001", mode: "ENDLESS", score: 1240, landings: 31, flightTime: "0:18:42", avatar: { shape: "Circle", eyes: "Dots" }, hue: "cyan" },
  { pilot: "PERIGEE", mode: "ENDLESS", score: 1150, landings: 19, flightTime: "0:22:48", avatar: { shape: "Cube", eyes: "Dots" }, hue: null },
  { pilot: "NOVA_TAIL", mode: "ENDLESS", score: 860, landings: 22, flightTime: "0:11:09", avatar: { shape: "Flower", eyes: "Stars" }, hue: "violet" },
];
