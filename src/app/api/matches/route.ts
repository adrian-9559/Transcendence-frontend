import { call, jsonBearer } from "@/lib/api-client";
import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiMatchHistory, isMatchOutcome, type MatchOutcome } from "@/lib/matches";

/**
 * `POST /api/matches` — el puente del juego al backend de partidas.
 *
 * Unity no puede llamar al backend: el access token vive en una cookie
 * `httpOnly` y esta ruta es el puente, igual que `/api/friends`. Recibe
 * el resultado de una partida, lo valida en espejo del `recordMatchSchema`
 * del backend y lo reenvía con `Bearer`. Devuelve el dato TAL Y COMO
 * LLEGA —`{ match, unlocked }`— con un 201, que es lo que Unity espera.
 *
 * La validación es mínima a propósito: `mode` y `timeMs` se comprueban
 * aquí para no gastar un viaje con lo que el backend rechazaría igual
 * con un 400; el resto solo se comprueba si viene, y lo que no venga
 * cuenta como 0 en el backend.
 */
export const dynamic = "force-dynamic";

type MatchMode = "landing" | "race";

interface MatchPayload {
  mode: MatchMode;
  score?: number;
  maxSpeed?: number;
  avgSpeed?: number;
  distance?: number;
  terrainTons?: number;
  asteroidsDestroyed?: number;
  playerHits?: number;
  hitAllPlayers?: boolean;
  /** Combustible consumido en la partida; el backend lo usa para `?metric=fuel`. */
  fuel?: number;
  timeMs: number;
  outcome?: MatchOutcome;
}

/**
 * `GET /api/matches?limit&offset` — el historial del piloto con sesión
 * (lo pinta el perfil). La query viaja tal cual: quien valida los
 * rangos es el backend.
 */
export async function GET(request: Request): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  try {
    return ok(await apiMatchHistory(accessToken, new URL(request.url).search));
  } catch (error) {
    switch (backendStatus(error)) {
      case 400:
        return fail(400, "Those pages do not exist");
      case 401:
        return refuse();
      default:
        return fail(503, "Your matches are unavailable right now");
    }
  }
}

/** `POST` con `{ mode, timeMs, ... }`. 201 al registrarla. */
export async function POST(request: Request): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const body: unknown = await request.json().catch(() => null);
  const payload = toPayload(body);

  if (!payload) {
    return fail(400, "That match result cannot be recorded");
  }

  try {
    const data = await call<unknown>("/api/matches", {
      method: "POST",
      headers: jsonBearer(accessToken),
      body: JSON.stringify(payload),
    });

    return ok(data, 201);
  } catch (error) {
    return failure(error);
  }
}

/**
 * Valida el cuerpo en espejo del `recordMatchSchema` del backend.
 *
 * `mode` obligatorio `"landing" | "race"`, `timeMs` número > 0, y el
 * resto opcional: números ≥ 0 (`asteroidsDestroyed` y `playerHits`
 * enteros) y `hitAllPlayers` booleano. Lo desconocido no se reenvía.
 */
function toPayload(body: unknown): MatchPayload | null {
  if (typeof body !== "object" || body === null) return null;

  const record = body as Record<string, unknown>;
  const { mode } = record;

  if (mode !== "landing" && mode !== "race") return null;

  const timeMs = record.timeMs;

  if (!isPositiveNumber(timeMs)) return null;

  const payload: MatchPayload = { mode, timeMs };

  const score = optionalNumber(record.score);
  const maxSpeed = optionalNumber(record.maxSpeed);
  const avgSpeed = optionalNumber(record.avgSpeed);
  const distance = optionalNumber(record.distance);
  const terrainTons = optionalNumber(record.terrainTons);
  const asteroidsDestroyed = optionalInt(record.asteroidsDestroyed);
  const playerHits = optionalInt(record.playerHits);
  const hitAllPlayers = optionalBoolean(record.hitAllPlayers);
  const fuel = optionalNumber(record.fuel);

  if (
    score === null ||
    maxSpeed === null ||
    avgSpeed === null ||
    distance === null ||
    terrainTons === null ||
    asteroidsDestroyed === null ||
    playerHits === null ||
    hitAllPlayers === null ||
    fuel === null
  ) {
    return null;
  }

  if (score !== undefined) payload.score = score;
  if (maxSpeed !== undefined) payload.maxSpeed = maxSpeed;
  if (avgSpeed !== undefined) payload.avgSpeed = avgSpeed;
  if (distance !== undefined) payload.distance = distance;
  if (terrainTons !== undefined) payload.terrainTons = terrainTons;
  if (asteroidsDestroyed !== undefined) {
    payload.asteroidsDestroyed = asteroidsDestroyed;
  }
  if (playerHits !== undefined) payload.playerHits = playerHits;
  if (hitAllPlayers !== undefined) payload.hitAllPlayers = hitAllPlayers;
  /* El combustible se validaba pero no se reenviaba: el ranking por
     FUEL nunca tenía datos. */
  if (fuel !== undefined) payload.fuel = fuel;
  if (isMatchOutcome(record.outcome)) payload.outcome = record.outcome;

  return payload;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Un campo numérico opcional: `undefined` si ausente, el número si es
 * ≥ 0, `null` si viene roto. El `null` es lo que invalida el cuerpo —
 * un ausente cuenta como 0 en el backend y no se puede rechazar—.
 */
function optionalNumber(value: unknown): number | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }

  return null;
}

/** Como `optionalNumber`, pero entero —`asteroidsDestroyed`, `playerHits`—. */
function optionalInt(value: unknown): number | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
    return value;
  }

  return null;
}

/** Como `optionalNumber`, pero booleano —`hitAllPlayers`—. */
function optionalBoolean(value: unknown): boolean | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return value;

  return null;
}

/**
 * Traduce un fallo del backend a una respuesta con su status.
 *
 * El 400 se conserva porque «cuerpo ilegible» lo puede arreglar quien
 * llama; el 401 es sesión caducada y se contesta como tal; el resto es
 * backend caído o forma inesperada, que para Unity es lo mismo —reintentar
 * más tarde—. El mensaje se sustituye: el del backend está escrito para
 * quien lee código, no para quien acaba de terminar una partida.
 */
function failure(error: unknown): Response {
  switch (backendStatus(error)) {
    case 400:
      return fail(400, "That match result cannot be recorded");
    case 401:
      return refuse();
    default:
      return fail(503, "Match recording is unavailable right now");
  }
}
