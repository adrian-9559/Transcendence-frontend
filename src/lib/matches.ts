import { bearer, call, jsonBearer } from "@/lib/api-client";
import { readAccessToken } from "@/lib/session";

/**
 * El historial de partidas del piloto (`GET /api/matches` del backend) y
 * el resultado de cada partida (`PATCH /api/matches/:id/outcome`).
 *
 * Módulo de servidor: lo usan las rutas puente de `app/api/matches`, que
 * son las que tienen el token. Los tipos los comparte con la pantalla.
 */

/** Cómo acabó una partida: aterrizaje, aterrizaje duro o explosión. */
export type MatchOutcome = "landed" | "hard" | "crash";

export interface MatchHistoryEntry {
  id: string;
  mode: "landing" | "race";
  score: number;
  timeMs: number;
  /** `null` en las partidas de antes de apuntar el resultado. */
  outcome: MatchOutcome | null;
  recordedAt: string;
}

export interface MatchHistory {
  entries: MatchHistoryEntry[];
  /** Todas las partidas del piloto, no solo las de esta página. */
  total: number;
  /** Mejor puntuación en una sola partida; `null` sin partidas. */
  best: number | null;
  limit: number;
  offset: number;
}

const OUTCOMES: readonly MatchOutcome[] = ["landed", "hard", "crash"];

export function isMatchOutcome(value: unknown): value is MatchOutcome {
  return typeof value === "string" && (OUTCOMES as readonly string[]).includes(value);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isMatchId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function num(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}

/**
 * Lee la respuesta del backend sin fiarse de su forma: una fila rota se
 * salta en vez de romper la lista entera.
 */
export function readMatchHistory(raw: unknown): MatchHistory {
  const data = isRecord(raw) ? raw : {};
  const entries = Array.isArray(data.entries) ? data.entries : [];

  return {
    entries: entries.flatMap((item): MatchHistoryEntry[] => {
      if (!isRecord(item) || typeof item.id !== "string") return [];
      return [
        {
          id: item.id,
          mode: item.mode === "race" ? "race" : "landing",
          score: num(item.score),
          timeMs: num(item.timeMs),
          outcome: isMatchOutcome(item.outcome) ? item.outcome : null,
          recordedAt: typeof item.recordedAt === "string" ? item.recordedAt : "",
        },
      ];
    }),
    total: num(data.total),
    best: data.best === null || data.best === undefined ? null : num(data.best),
    limit: num(data.limit),
    offset: num(data.offset),
  };
}

/** `GET /api/matches` del backend; `search` es la query tal cual. */
export async function apiMatchHistory(
  accessToken: string,
  search: string,
): Promise<MatchHistory> {
  const raw = await call<unknown>(`/api/matches${search}`, {
    headers: bearer(accessToken),
  });
  return readMatchHistory(raw);
}

/** `PATCH /api/matches/:id/outcome` del backend. */
export async function apiSetMatchOutcome(
  accessToken: string,
  matchId: string,
  outcome: MatchOutcome,
): Promise<void> {
  await call<unknown>(`/api/matches/${matchId}/outcome`, {
    method: "PATCH",
    headers: jsonBearer(accessToken),
    body: JSON.stringify({ outcome }),
  });
}

/**
 * La primera página del historial, leída en el servidor al pintar la
 * página. Así la lista llega ya pintada (sin «LOADING») y el recuadro
 * puede hacer la transición del perfil a `/profile/matches` en el mismo
 * fotograma. `null` si no hay sesión o el backend no responde: entonces
 * la lista se pide desde el navegador como antes.
 */
export async function getMatchHistory(limit: number): Promise<MatchHistory | null> {
  const accessToken = await readAccessToken();
  if (!accessToken) return null;
  try {
    return await apiMatchHistory(accessToken, `?limit=${limit}&offset=0`);
  } catch {
    return null;
  }
}
