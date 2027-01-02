import type { LeaderboardMode, LeaderboardPeriod } from "@/lib/leaderboard";

/**
 * Las partidas del invitado (PLAY AS GUEST), guardadas en el navegador.
 *
 * Sin sesión la partida no se manda al backend (la web no deja salir el
 * `POST /api/matches` del invitado, ver `unity-game.tsx`), así que la
 * web apunta aquí cada resultado que le manda Unity para que
 * el ranking pueda poner al invitado en su sitio y animarle a entrar.
 *
 * `sessionStorage` y no `localStorage`, a propósito: dura lo que la
 * pestaña, que es lo que prometen los Términos al invitado ("el
 * progreso puede perderse al terminar la sesión"). No hay datos
 * personales: solo modo, puntos, desenlace y hora.
 *
 * Unity solo le pasa a la web los puntos de cada partida
 * (`moonlander:match-result`); el resto de estadísticas va directo al
 * backend. Por eso el invitado solo puede compararse por puntuación.
 */

const KEY = "ll.guest.matches";

/** Tope de partidas guardadas: de sobra para una sesión de juego. */
const MAX_MATCHES = 500;

export type GuestOutcome = "success" | "hard" | "crash";

export interface GuestMatch {
  mode: string;
  points: number;
  outcome: GuestOutcome;
  /** `Date.now()` al terminar. */
  at: number;
}

/** Ventanas rodantes de `period`, las mismas que usa el backend. */
const PERIOD_WINDOWS_MS: Record<LeaderboardPeriod, number | null> = {
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  all: null,
};

function isGuestMatch(value: unknown): value is GuestMatch {
  if (typeof value !== "object" || value === null) return false;
  const match = value as Record<string, unknown>;
  return (
    typeof match.mode === "string" &&
    typeof match.points === "number" &&
    Number.isFinite(match.points) &&
    (match.outcome === "success" ||
      match.outcome === "hard" ||
      match.outcome === "crash") &&
    typeof match.at === "number"
  );
}

/** Lee la lista tal cual está guardada (texto), o `null`. */
export function readGuestMatchesRaw(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    // Almacenamiento bloqueado (modo privado estricto): sin partidas.
    return null;
  }
}

/** Convierte el texto guardado en partidas válidas; lo raro se descarta. */
export function parseGuestMatches(raw: string | null): GuestMatch[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isGuestMatch) : [];
  } catch {
    return [];
  }
}

/** Apunta una partida del invitado. Si no se puede guardar, no pasa nada. */
export function recordGuestMatch(match: GuestMatch): void {
  try {
    const matches = parseGuestMatches(readGuestMatchesRaw());
    matches.push(match);
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify(matches.slice(-MAX_MATCHES)),
    );
  } catch {
    // Lleno o bloqueado: la partida se juega igual, solo no se cuenta.
  }
}

/**
 * Mejor puntuación en una sola partida y partidas del invitado en el
 * periodo y el modo elegidos, igual que la métrica `bestScore` del
 * backend (un choque cuenta como partida con 0 puntos). El modo del
 * ranking (`landing`/`race`) se traduce a los ids de tarjeta que
 * guarda Unity (`endless`/`time-attack`); se aceptan también los
 * ids del backend por si cambia el origen del registro.
 */
export function guestBest(
  matches: GuestMatch[],
  period: LeaderboardPeriod,
  mode: LeaderboardMode = "all",
  now: number = Date.now(),
): { value: number; matchesPlayed: number } {
  const window = PERIOD_WINDOWS_MS[period];
  const inMode =
    mode === "all"
      ? matches
      : matches.filter((match) =>
          mode === "landing"
            ? match.mode === "endless" || match.mode === "landing"
            : match.mode === "time-attack" || match.mode === "race",
        );
  const inPeriod =
    window === null
      ? inMode
      : inMode.filter((match) => match.at >= now - window);

  return {
    value: inPeriod.reduce((best, match) => Math.max(best, match.points), 0),
    matchesPlayed: inPeriod.length,
  };
}
