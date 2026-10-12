import { fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiChatHistory, apiListFriends } from "@/lib/social";
import type { WireMessage } from "@/lib/social-wire";

/**
 * `GET /api/chat/conversations` — una conversación por amigo.
 *
 * ── POR QUÉ HACE UN FAN-OUT EN VEZ DE UNA LLAMADA ───────────────
 * El backend no tiene una lista de conversaciones: `GET /api/friends`
 * devuelve las amistades y `GET /api/chat/:id/messages` devuelve UN
 * hilo. La previa de cada fila de la lista —«lo último que escribió»—
 * no está en ninguna de las dos, así que hay que cruzarlas.
 *
 * Y el cruce se hace AQUÍ, en el servidor, y no en el navegador por
 * una razón que no es estética: el token no sale de aquí. Cada
 * llamada al historial necesita el access token, y si el navegador
 * hiciera el cruce tendría que pedir el token para poderarlo. Que el
 * navegador haga UNA petición y este servidor haga N es lo que
 * permite que el token siga escondido.
 *
 * ── POR QUÉ ES UN N+1 Y CÓMO SE QUITA ──────────────────────────
 * Con veinte amigos son veinte llamadas al backend, y cada una
 * vuelve a validar el token contra Supabase Auth. Es caro y se nota.
 * Se quita con una ruta en el backend que devuelva ya la fila
 * montada —`GET /api/chat/conversations`, con el contrato en
 * `docs/BACKEND-PEDIDO.md`— y el cambio aquí es borrar `preview()` y
 * llamar a esa. Está marcado abajo con ese nombre para que se vea que
 * es un andamio, no una decisión.
 *
 * ── Y POR QUÉ EL LÍMITE ES 100 ─────────────────────────────────
 * `chat.repository.ts` ordena ascendente y corta con `limit`, así que
 * sin `before` devuelve los MÁS ANTIGUOS de la conversación, no los
 * últimos —es un fallo del backend, está reportado en el documento de
 * arriba—. Por eso se pide el tope de 100 y se coge el último: es lo
 * más cercano a «lo último que dijo» que se puede sacar hoy. En una
 * conversación de más de 100 mensajes la previa puede quedarse atrás
 * hasta que ese hilo se abra o llegue algo nuevo por el socket, y se
 * arregla solo con la ruta de la que se habla arriba.
 */
export const dynamic = "force-dynamic";

/** El tope de `limit` en el backend: pedir más da un 400. */
const PREVIEW_LIMIT = 100;

export async function GET(): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  try {
    const { friends } = await apiListFriends(accessToken);

    /* Un amigo con el que el hilo ya no se puede leer no puede dejar la
       lista entera sin pintar: el 404 se come y esa fila sale sin previa.
       Un hilo ilegible es un hilo sin previa. */
    const rows = await Promise.all(
      friends.map(async (peer) => ({ peer, lastMessage: await preview(accessToken, peer.id) })),
    );

    return ok({ conversations: rows });
  } catch {
    return fail(503, "Conversations are unavailable right now");
  }
}

/** Lo último que hay en el hilo con `userId`, o `null`. */
async function preview(accessToken: string, userId: string): Promise<WireMessage | null> {
  try {
    const messages = await apiChatHistory(accessToken, userId, { limit: PREVIEW_LIMIT });

    return messages.at(-1) ?? null;
  } catch {
    return null;
  }
}