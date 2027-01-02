import { bearer, call } from "@/lib/api-client";

/**
 * El cliente del ranking contra el backend, desde el servidor.
 *
 * Hermano de `api.ts` y `social.ts`, con el mismo reparto: la ruta del
 * navegador abre la cookie cifrada, saca el access token de ahí y llama
 * con él. El navegador nunca habla con el backend directamente para
 * esto, así que nada de este módulo debe acabar en un bundle de
 * navegador.
 *
 * Lo que se le pide es una sola cosa:
 *
 *   GET /api/leaderboard?metric&mode&period&from&to&scope&limit&offset
 *
 * El ranking se calcula en vivo en cada petición (no hay caché ni tabla
 * resumen), así que lo que devuelva aquí es la verdad del momento. La
 * query viaja tal cual llega del navegador: quien la valida es el
 * backend, que distingue un filtro mal combinado (400) de uno que no
 * existe (se ignora), y duplicar esas reglas aquí sería un segundo
 * sitio donde pudieran desviarse.
 *
 * Lo que sí se normaliza aquí es la FORMA: las listas tienen que ser
 * listas y los números números, porque una respuesta a medias acabaría
 * pintada como una tabla vacía en vez de como un fallo. Lo que decide
 * cómo se pinta un piloto —nombre raro, avatar que no existe— es cosa
 * del navegador, igual que en `friends`.
 */

/** Métricas que el backend sabe ordenar (`?metric=`). */
export type LeaderboardMetric =
  | "score"
  | "bestScore"
  | "distance"
  | "terrainTons"
  | "playerHits"
  | "asteroidsDestroyed"
  | "maxSpeed"
  | "avgSpeed"
  | "fuel"
  | "timeMs"
  | "matchesPlayed";

export type LeaderboardMode = "all" | "landing" | "race";
export type LeaderboardPeriod = "all" | "day" | "week" | "month";
export type LeaderboardScope = "all" | "friends";

export interface LeaderboardPilot {
  /** UUID; `""` si la respuesta no lo trae, que no debería pasar. */
  id: string;
  /** `null` si el piloto aún no fijó nombre. */
  name: string | null;
  level: number;
  /**
   * `{ shape, eyes, color }` sin tocar, o `null`. `unknown` a propósito:
   * quién sabe qué forma es válida es el navegador, con
   * `readPilotAvatar`/`PilotMark`, que es donde se decide además qué
   * avatar se pinta ante una forma que el proyecto no conoce.
   */
  avatar: unknown;
  avatarUrl: string | null;
}

export interface LeaderboardRow {
  rank: number;
  pilot: LeaderboardPilot;
  /** El valor de `metric` ya agregado por el backend. */
  value: number;
  matchesPlayed: number;
}

/** Tu posición en el ranking completo, aunque tu fila no esté en la página. */
export interface LeaderboardMe {
  rank: number;
  value: number;
  matchesPlayed: number;
}

export interface LeaderboardFilters {
  metric: LeaderboardMetric;
  mode: LeaderboardMode;
  period: LeaderboardPeriod;
  from: string | null;
  to: string | null;
  scope: LeaderboardScope;
}

export interface LeaderboardData {
  entries: LeaderboardRow[];
  /** Pilotos que entran con estos filtros, no filas de la página. */
  total: number;
  limit: number;
  offset: number;
  filters: LeaderboardFilters;
  me: LeaderboardMe | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Un entero ≥ 0, o `default`. Los decimales y NaN no pasan. */
function count(value: unknown, fallback: number): number {
  const number = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const int = Math.trunc(number);
  return int >= 0 ? int : fallback;
}

/** Un número ≥ 0, o `0`. El backend solo manda valores positivos. */
function amount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

/** Un string no vacío, o `null`. */
function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function pilot(value: unknown): LeaderboardPilot {
  const raw = isRecord(value) ? value : {};

  return {
    id: text(raw.id) ?? "",
    name: text(raw.name),
    level: Math.max(1, count(raw.level, 1)),
    avatar: isRecord(raw.avatar) ? raw.avatar : null,
    avatarUrl: text(raw.avatarUrl) ?? text(raw.avatar_url),
  };
}

function entry(value: unknown): LeaderboardRow | null {
  if (!isRecord(value)) return null;

  const rank = count(value.rank, 0);
  if (rank < 1) return null;

  return {
    rank,
    pilot: pilot(value.pilot),
    value: amount(value.value),
    matchesPlayed: count(value.matchesPlayed, 0),
  };
}

function me(value: unknown): LeaderboardMe | null {
  if (!isRecord(value)) return null;

  const rank = count(value.rank, 0);
  if (rank < 1) return null;

  return {
    rank,
    value: amount(value.value),
    matchesPlayed: count(value.matchesPlayed, 0),
  };
}

function filters(value: unknown): LeaderboardFilters {
  const raw = isRecord(value) ? value : {};

  return {
    metric: (text(raw.metric) ?? "score") as LeaderboardMetric,
    mode: (text(raw.mode) ?? "all") as LeaderboardMode,
    period: (text(raw.period) ?? "all") as LeaderboardPeriod,
    from: text(raw.from),
    to: text(raw.to),
    scope: (text(raw.scope) ?? "all") as LeaderboardScope,
  };
}

/**
 * `GET /api/leaderboard` con la query que pida la pantalla.
 *
 * `search` es el query string tal cual (`?metric=score&…`, o vacío para
 * el ranking general). Se normaliza la forma de la respuesta pero no se
 * tocan los valores: un `value` raro se pinta como esté, porque
 * inventar un 0 sería un piloto con marcador en cero que en realidad
 * tiene puntos.
 *
 * `accessToken` null es el invitado: se pide sin `Authorization` y el
 * backend devuelve el ranking público con `me: null`.
 */
export async function apiLeaderboard(
  accessToken: string | null,
  search: string,
): Promise<LeaderboardData> {
  const data = await call<Record<string, unknown>>(`/api/leaderboard${search}`, {
    headers: accessToken ? bearer(accessToken) : undefined,
  });

  const rawEntries = Array.isArray(data?.entries) ? data.entries : [];

  return {
    entries: rawEntries
      .map(entry)
      .filter((row): row is LeaderboardRow => row !== null),
    total: count(data?.total, 0),
    limit: count(data?.limit, 50),
    offset: count(data?.offset, 0),
    filters: filters(data?.filters),
    me: me(data?.me),
  };
}
