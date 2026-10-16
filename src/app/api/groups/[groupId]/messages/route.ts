import { fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiGroupHistory, isGroupId } from "@/lib/social";

/**
 * `GET /api/groups/:groupId/messages` — el hilo de un grupo.
 *
 * ── ESTE ENDPOINT TODAVÍA NO ESTÁ EN EL BACKEND ────────────────
 * El backend guarda los mensajes de grupo y los entrega en directo por
 * el WebSocket, pero no tiene ruta para leerlos después: `GET
 * /api/chat/:userId/messages` solo entiende amistades, y su
 * `getHistory` sale con un 404 en cuanto no hay amistad aceptada. El
 * contrato que este puente pide está escrito en
 * `docs/BACKEND-PEDIDO.md` §4, y es un 404 honesto —y no un error—
 * mientras no exista.
 *
 * ── POR QUÉ `available` Y NO UNA LISTA VACÍA ─────────────────────
 * Por lo mismo que en `/api/users`. Una lista vacía dice «este grupo no
 * tiene mensajes», que es una afirmación sobre el mundo y nada detrás
 * la sostiene; `available: false` dice «esto todavía no funciona», que
 * es la verdad. Y no es una diferencia de matiz: en un grupo que lleva
 * una hora funcionando, un hilo que aparece vacío hace creer que nadie
 * ha escrito nada, cuando lo que pasa es que nadie ha podido mirar.
 *
 * `before` y `limit` se validan aquí para no gastar una ida y vuelta en
 * una llamada que el backend va a rechazar de todas formas, con los
 * mismos números que pone `/api/chat/[userId]/messages`.
 */
export const dynamic = "force-dynamic";

/** El máximo que acepta `limit` en `chat.model.ts`. */
const MAX_LIMIT = 100;

/** El defecto que usa el backend cuando no le mandas `limit`. */
const DEFAULT_LIMIT = 50;

type Context = { params: Promise<{ groupId: string }> };

export async function GET(request: Request, { params }: Context): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const { groupId } = await params;

  if (!isGroupId(groupId)) {
    return fail(400, "That group cannot be identified");
  }

  const search = new URL(request.url).searchParams;
  const before = search.get("before") ?? undefined;
  const limit = limitOf(search.get("limit"));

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
    const messages = await apiGroupHistory(accessToken, groupId, { before, limit });

    if (messages === null) {
      return ok({ available: false, messages: [] as never[] });
    }

    return ok({ available: true, messages });
  } catch {
    /* Un 503 es un 503 y tiene que verse como un 503: aquí lo único que
       se traduce a «todavía no está» es el 404, y ya lo ha hecho
       `apiGroupHistory` devolviendo `null`. */
    return fail(503, "The group conversation is unavailable right now");
  }
}

function limitOf(value: string | null): number | null {
  if (value === null) return DEFAULT_LIMIT;

  const limit = Number(value);

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) return null;

  return limit;
}