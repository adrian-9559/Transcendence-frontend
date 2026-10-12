"use client";

import { ask, BridgeError } from "@/lib/bridge";
import {
  sendOverSocket,
  type Confirmation,
} from "@/lib/chat-socket";
import {
  toMessages,
  toPilot,
  type Message,
  type Pilot,
} from "@/lib/social-wire";

/**
 * El contrato del chat, y ahora sí su implementación real.
 *
 * Lo que este archivo prometía al principio sigue siendo lo que
 * prometa: cuatro funciones y cuatro tipos, y son los mismos que tendrá
 * el módulo del backend. La página y los componentes no saben de dónde
 * salen los mensajes, solo piden. Lo que cambió es lo que hay debajo,
 * que era un almacén de memoria con una semilla y ahora son las rutas
 * de `/api/*` y el WebSocket.
 *
 * ── POR QUÉ ESTAS FUNCIONES SON `async` Y NO SIMPLES ───────────
 * Porque lo que hay debajo es red. Si `listConversations` devolviera un
 * array de golpe, `useEffect` lo pinta en el primer fotograma y no hay
 * forma honesta de meter el «cargando» en medio sin reescribir el
 * componente. Devolviendo una promesa, la pantalla de carga existe
 * porque tiene que existir.
 *
 * ── POR QUÉ NO HAY `POST /read` ────────────────────────────────
 * Porque el backend no tiene acuses de lectura —`CHAT.md` §1 los deja
 * fuera de alcance a propósito— y el contador de no leídos que se
 * pinte es, por tanto, de esta sesión y no del servidor. Se explica en
 * `unread.ts`, que es donde vive, y no aquí.
 *
 * ── POR QUÉ `Conversation.id` ES EL ID DEL AMIGO ───────────────
 * El backend no tiene conversaciones como objetos: una conversación es
 * un amigo, y su hilo es `GET /api/chat/:friendId/messages`. Antes el
 * id era inventado (`conv-void-walker`), y con el backend ya no tiene
 * sitio: el id que manda es el del otro piloto, porque es el único que
 * significan las dos cosas a la vez —abrir el hilo y mandarle un
 * mensaje—.
 */

/* ══ LOS TIPOS ═══════════════════════════════════════════════ */

/** Cuánto de aquí está el otro piloto, según lo último que se sabe de él. */
export type Presence = "online" | "recently" | "offline";

/**
 * La otra persona de una conversación.
 *
 * Lo mínimo para dibujarla: un nombre, un avatar y un color. El color es
 * un `ThemeId` —uno de los siete acentos del proyecto— y no un color
 * suelto, para que la multitud del chat no pueda inventarse tonos que no
 * existen en la paleta.
 *
 * `presence` NO es lo que el backend dice: el backend no tiene presencia.
 * Se deriva de `lastSignInAt`, que es de lo único que hay, y por eso el
 * comentario largo de la función que la decide está en
 * `presenceFrom`, no en el sitio donde se pinta.
 */
export interface Peer extends Pilot {
  presence: Presence;
}

/** Una conversación: el piloto y lo último que hay en el hilo. */
export interface Conversation {
  /** El id del otro piloto. Es lo que se manda y lo que se consulta. */
  id: string;
  peer: Peer;
  lastMessage: Message | null;
}

/**
 * Cuántos caracteres caben en un mensaje.
 *
 * Está en el contrato y no en el componente porque no es una decisión de
 * la pantalla: es el `max(1000)` de `chatBodySchema`, en
 * `src/models/chat.model.ts` del backend. Los dos números están escritos
 * en dos sitios porque no hay contrato compartido entre repos, y ese es
 * el precio de esa decisión.
 *
 * Sin esto, un mensaje de 1001 caracteres sale del navegador, el gateway
 * lo rechaza con `BAD_FRAME` porque el frame no valida, y el mensaje se
 * queda en pantalla marcado como no entregado. Quien lo escribió no hizo
 * nada raro y el único rastro es un error del servidor que no tiene nada
 * que ver con lo que hizo.
 */
export const MESSAGE_LIMIT = 1000;

export type { Message } from "@/lib/social-wire";
export { listenChat, listenStatus, stopChat } from "@/lib/chat-socket";
export type { SocketEvent, SocketStatus } from "@/lib/chat-socket";

/* ══ NORMALIZAR ═════════════════════════════════════════════
   Los valores válidos del avatar y del color están escritos dos
   veces, aquí y en los del backend, y esa duplicación se rompe sola en
   cuanto uno de los dos lados añade un valor. El que recibe datos ajenos
   es el que tiene que comprobar que lo que le llega es de su lista: un
   valor desconocido no es un estado, es basura.

   El reparto es el mismo que hace `session-keys.ts` con el usuario, y
   por el mismo motivo: los dos normalizadores tienen que decir lo
   mismo, o el perfil y el chat acaban mostrando campos distintos del
   mismo usuario. */

/** La presencia, deducida de cuándo se vio al piloto por última vez. */
function presenceFrom(lastSeenAt: number | null): Presence {
  /* Sin `lastSignInAt` no hay nada que decir, y lo que se dice es que no
     está aquí: un `online` inventado es la clase de mentira que hace que
     alguien espere una respuesta que no va a llegar. */
  if (lastSeenAt === null) return "offline";

  const ago = Date.now() - lastSeenAt;

  /* OJO, y hay que decirlo en voz alta: `lastSignInAt` de Supabase es el
     último INICIO DE SESIÓN o refresco de token, no la última actividad.
     Supabase refresca el access token cuando va a caducar —por defecto,
     cada hora—, así que un piloto con la pestaña abierta sube ese campo
     cada hora como mucho. Con eso en mente los cortes son generosos a
     propósito: cinco minutos es «acaba de entrar» y una semana es
     «ronda el vez», y lo que hay en medio es «ha entrado esta semana»,
     que es exactamente lo que se puede afirmar. */
  if (ago <= 5 * 60_000) return "online";
  if (ago <= 7 * 24 * 60 * 60_000) return "recently";

  return "offline";
}

function toPeer(value: unknown): Peer | null {
  const pilot = toPilot(value);

  if (!pilot) return null;

  return { ...pilot, presence: presenceFrom(pilot.lastSeenAt) };
}

/* ══ LAS CUATRO LLAMADAS ════════════════════════════════════ */

/** Lo que `/api/chat/conversations` contesta. */
interface ConversationsPayload {
  conversations: { peer: unknown; lastMessage: unknown }[];
}

/**
 * Las conversaciones de este piloto, de la más reciente a la más vieja.
 *
 * El orden no lo decide quien llama: sale de los mensajes. Es lo que hace
 * un chat de verdad —lo que acabas de escribir sube— y además evita que
 * haya un sitio donde el orden y la última hora se contradigan.
 *
 * Un amigo sin hilo legible sale igualmente, con la previa a `null`: es
 * un amigo, y la lista es de amigos. La ruta de servidor ya se come los
 * 404 por amigo justamente para que esto no tenga que decidir nada.
 */
export async function listConversations(): Promise<Conversation[]> {
  const payload = await ask<ConversationsPayload>("/api/chat/conversations");
  const rows = Array.isArray(payload?.conversations) ? payload.conversations : [];

  const conversations = rows
    .map((row) => {
      const peer = toPeer(row?.peer);
      if (!peer) return null;

      const last = row?.lastMessage === null ? null : toMessages([row?.lastMessage])[0];

      return { id: peer.id, peer, lastMessage: last ?? null };
    })
    .filter((row): row is Conversation => row !== null);

  conversations.sort((a, b) => (b.lastMessage?.sentAt ?? 0) - (a.lastMessage?.sentAt ?? 0));

  return conversations;
}

/**
 * Los mensajes de una conversación, del más antiguo al más reciente.
 *
 * Siempre en ese orden y siempre la lista completa. Un chat que devuelve
 * «los mensajes desde tal punto» obliga a que quien llama lleve la cuenta
 * de por dónde iba, y esa cuenta se equivoca en cuanto la página se
 * recarga a mitad de camino.
 *
 * Lanza cuando esa persona no es un amigo aceptado —el backend responde
 * 404— porque eso no es «no hay mensajes», es «esto no se puede leer»,
 * y quien lo llama tiene que poder distinguir las dos cosas.
 */
export async function listMessages(conversationId: string): Promise<Message[]> {
  try {
    const payload = await ask<{ messages: unknown[] }>(
      `/api/chat/${encodeURIComponent(conversationId)}/messages`,
    );

    return toMessages(payload?.messages);
  } catch (error) {
    if (error instanceof BridgeError && error.status === 404) {
      throw new Error("NOT_FRIENDS");
    }

    throw error;
  }
}

/**
 * Manda un mensaje y devuelve lo que el servidor confirma.
 *
 * El optimista —el que ve el que escribe— lo pone quien llama, con el
 * `id` que se le ocurra y en estado `pending`. Esta función devuelve el
 * `id` del servidor y la hora que le ha puesto, y a partir de ahí manda
 * el del servidor: si los dos no coinciden, al recargar la página el
 * mensaje que sigue en el hilo es distinto del que se había escrito, y el
 * que escribió no aparece nunca.
 *
 * Se lanza —en vez de devolver `null`— cuando no hay texto, cuando el
 * texto es demasiado largo o cuando no hay conexión: es una llamada que
 * no debería hacerse, y eso es un fallo de programación, que se dice con
 * un `throw` y no con un valor.
 *
 * El `maxLength` del `textarea` ya impide llegar hasta aquí con un texto
 * demasiado largo, así que esto parece redundante. Se queda a propósito:
 * el `maxLength` protege el teclado y el pegado, y esto protege el resto
 * —un texto puesto a mano, uno restaurado de algún sitio— y sobre todo
 * protege la promesa: `sendMessage` no promete algo que el servidor va a
 * rechazar. Una promesa que se rompe por una regla del otro lado es la
 * forma más cara de que un contrato sea una promesa.
 */
export async function sendMessage(
  conversationId: string,
  body: string,
): Promise<Confirmation> {
  const trimmed = body.trim();

  if (!trimmed) throw new Error("EMPTY_MESSAGE");
  if (trimmed.length > MESSAGE_LIMIT) throw new Error("MESSAGE_TOO_LONG");

  return sendOverSocket(conversationId, trimmed);
}

/**
 * Une el historial que viene del servidor con lo que ya había en
 * memoria para ese hilo.
 *
 * Hace falta porque las dos cosas llegan por caminos distintos y
 * ninguna espera a la otra: el historial se pide al abrir el hilo,
 * pero un mensaje puede entrar por el socket mientras esa petición está
 * en vuelo —y también ANTES de abrirlo, que es justo el caso que dejó
 * de funcionar cuando `threads` decidía a la vez si un hilo estaba
 * cargado.
 *
 * Dos reglas, y las dos importan:
 *
 *   · **Por `id`.** El mensaje que llega por el socket y el que viene
 *     en el historial son el MISMO mensaje —el servidor ya lo guardó
 *     y lo entrega por los dos lados—, así que el que ya está en la
 *     lista manda y el otro se descarta.
 *   · **En orden de `sentAt`.** El historial llega en ascendente pero
 *     no cubre lo que llegó después, y la columna de horas del hilo
 *     no puede mentir sobre el orden.
 *
 * El mensaje optimista —el que se pinta antes de que el servidor lo
 * confirme— sobrevive al merge porque su id es local y no puede
 * coincidir con ninguno del servidor. Eso es lo que hace que esto sea
 * una fusión y no solo una deduplicación.
 */
export function mergeThread(history: Message[], arrived: Message[]): Message[] {
  if (arrived.length === 0) return history;

  const known = new Set(history.map((message) => message.id));
  const extra = arrived.filter((message) => !known.has(message.id));

  if (extra.length === 0) return history;

  return [...history, ...extra].sort((a, b) => a.sentAt - b.sentAt);
}