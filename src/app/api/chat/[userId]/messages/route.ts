import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiChatHistory, isUserId } from "@/lib/social";

/**
 * `GET /api/chat/:userId/messages` — el hilo con ese amigo.
 *
 * Pasa lo que llega sin normalizar, como `/api/friends`: el navegador
 * es quien decide qué es un mensaje pintable (`toMessages`), porque es
 * quien lo pinta. El backend además responde 404 si no sois amigos, y
 * eso se deja pasar tal cual: es el mismo 404 que diría un hilo vacío,
 * y quien lo recibe tiene que leerlo como lo que es.
 *
 * `before` e `limit` se validan aquí para no gastar una ida y vuelta
 * en una llamada que el backend va a rechazar de todas formas, y los
 * límites son los del backend —los mismos números, escritos dos
 * veces porque están en dos sitios y no hay un contrato compartido
 * entre repos—.
 */
export const dynamic = "force-dynamic";

/** El máximo que acepta `limit` en `chat.model.ts`. */
const MAX_LIMIT = 100;

/** El defecto que usa el backend cuando no le mandas `limit`. */
const DEFAULT_LIMIT = 50;

type Context = { params: Promise<{ userId: string }> };

export async function GET(request: Request, { params }: Context): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const { userId } = await params;

  if (!isUserId(userId)) {
    return fail(400, "That pilot cannot be identified");
  }

  const params$ = new URL(request.url).searchParams;
  const before = params$.get("before") ?? undefined;
  const limit = limitOf(params$.get("limit"));

  if (limit === null) {
    return fail(400, `The limit must be a whole number between 1 and ${MAX_LIMIT}`);
  }

  /* `before` lo manda el navegador con la fecha del mensaje más antiguo
     que ya tiene, y eso lo produce `Date.toISOString`. Si viene otra
     cosa es una llamada a mano o un estado guardado de hace tres
     versiones: no sale a la red, se responde 400. */
  if (before !== undefined && !Number.isFinite(Date.parse(before))) {
    return fail(400, "The cursor is not a valid instant");
  }

  try {
    return ok({ messages: await apiChatHistory(accessToken, userId, { before, limit }) });
  } catch (error) {
    return failure(error);
  }
}

function limitOf(value: string | null): number | null {
  if (value === null) return DEFAULT_LIMIT;

  const limit = Number(value);

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) return null;

  return limit;
}

/**
 * El 404 no se distingue de un hilo vacío a propósito: el backend
 * responde igual cuando no hay amistad aceptada con esa persona, y en
 * los dos casos lo único cierto es que ese hilo no se puede leer.
 */
function failure(error: unknown): Response {
  switch (backendStatus(error)) {
    case 400:
      return fail(400, "That pilot cannot be identified");
    case 404:
      return fail(404, "There is no conversation with that pilot");
    default:
      return fail(503, "The conversation is unavailable right now");
  }
}