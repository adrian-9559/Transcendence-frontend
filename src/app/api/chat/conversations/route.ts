import { fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import {
  apiChatHistory,
  apiGroupHistory,
  apiListFriends,
  apiListGroups,
} from "@/lib/social";
import type { WireGroup, WireMessage } from "@/lib/social-wire";

/**
 * `GET /api/chat/conversations` — una conversación por amigo, y una
 * más por grupo.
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
 *
 * ── Y LOS GRUPOS ───────────────────────────────────────────────
 * Los grupos no salen de esta llamada: salen de `GET /api/groups`, que
 * el backend sí tiene, y van en SU PROPIA lista. No se meten en
 * `conversations` porque no son la misma cosa —elnormalizador de una
 * fila de amigo y el de un grupo no se parecen, y una lista con las
 * dos mezcladas obliga a preguntar «¿qué es esto?» en cada fila—.
 * El navegador las junta y las ordena por su cuenta.
 *
 * Su previa tiene el mismo problema que la de los amigos y además uno
 * peor: `GET /api/groups/:id/messages` NO EXISTE TODAVÍA, así que hoy
 * `preview()` se come el 404 y todos los grupos salen con la previa
 * vacía. Es un andamio que se arregla solo en cuanto la ruta exista —
 * este archivo no cambia— y mientras tanto lo dice la pantalla, que
 * es donde tiene que oírse.
 *
 * Y si `GET /api/groups` falla —un despliegue viejo del backend, sin
 * ruta de grupos todavía— los chats de amigo siguen saliendo. Un
 * grupo que no se puede listar no puede ser motivo para que el chat
 * entero se quede en blanco.
 */
export const dynamic = "force-dynamic";

/** El tope de `limit` en el backend: pedir más da un 400. */
const PREVIEW_LIMIT = 100;

export async function GET(): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  try {
    const [{ friends }, groups] = await Promise.all([
      apiListFriends(accessToken),
      /* Los grupos son un extra: si la ruta no está, se sigue sin ellos
         en vez de perder los chats que sí funcionan. */
      apiListGroups(accessToken).catch(() => [] as WireGroup[]),
    ]);

    /* Un amigo con el que el hilo ya no se puede leer no puede dejar la
       lista entera sin pintar: el 404 se come y esa fila sale sin previa.
       Un hilo ilegible es un hilo sin previa. */
    const conversations = await Promise.all(
      friends.map(async (peer) => ({ peer, lastMessage: await preview(accessToken, peer.id) })),
    );

    /* Lo mismo con los grupos, y con la misma regla: un 404 por grupo
       —que es lo que hay hoy, siempre— sale como una fila sin previa y
       no como un fallo de la lista entera. */
    const listed = await Promise.all(
      groups.map(async (group) => ({
        group,
        lastMessage: await groupPreview(accessToken, group.id),
      })),
    );

    return ok({ conversations, groups: listed });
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

/**
 * Lo último que hay en el grupo, o `null`.
 *
 * Se diferencia de `preview` solo en qué ruta pregunta, y con el mismo
 * criterio: cualquier fallo es una fila sin previa. El 404 —que es lo
 * que devuelve hoy el backend, porque la ruta no existe— y un 503 se
 * ven igual desde aquí, y está bien: quien pinte tiene una fila de
 * grupo, y el aviso de que el historial todavía no está lo pone la
 * pantalla al abrir el hilo, que es donde se puede hacer algo con él.
 */
async function groupPreview(
  accessToken: string,
  groupId: string,
): Promise<WireMessage | null> {
  try {
    const messages = await apiGroupHistory(accessToken, groupId, { limit: PREVIEW_LIMIT });

    return messages?.at(-1) ?? null;
  } catch {
    return null;
  }
}