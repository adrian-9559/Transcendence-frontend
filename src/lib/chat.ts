"use client";

import { ask, BridgeError } from "@/lib/bridge";
import {
  sendOverSocket,
  type Confirmation,
} from "@/lib/chat-socket";
import {
  toGroup,
  toMessages,
  toPilot,
  type Message,
  type Pilot,
} from "@/lib/social-wire";
import type { PilotAvatar } from "@/data/eye";
import type { ThemeId } from "@/data/themes";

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
 * ── POR QUÉ `Conversation.id` ES EL OTRO PILOTO, O EL GRUPO ────
 * El backend no tiene conversaciones como objetos: una conversación es
 * un amigo, y su hilo es `GET /api/chat/:friendId/messages`. Antes el
 * id era inventado (`conv-void-walker`), y con el backend ya no tiene
 * sitio: el id que manda es el del otro piloto, porque es el único que
 * significan las dos cosas a la vez —abrir el hilo y mandarle un
 * mensaje—.
 *
 * Y con los grupos pasa lo mismo, y por eso no hay un id aparte: el
 * hilo de un grupo se abre con `/api/groups/:groupId/messages` y se
 * escribe mandando `to` con el UUID del grupo por el MISMO socket. El
 * backend decide cuál de las dos cosas es cada id —`isGroupMember`
 * primero, amistad después—, así que aquí no hay que decidirlo
 * tampoco: el id es el id y el servidor lo resuelve.
 *
 * ── POR QUÉ HAY DOS HISTORALES Y NO UNO ───────────────────────
 * Porque el backend solo tiene uno de los dos. El de un amigo está
 * (`GET /api/chat/:id/messages`); el de un grupo no existe todavía, y
 * su 404 se traduce a `available: false` en vez de a una lista vacía
 * —que sería afirmar que nadie ha escrito nada—. Está pedido en
 * `docs/BACKEND-PEDIDO.md` §4, y es el único punto por el que esta
 * pantalla se queda corta.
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

/**
 * Una fila de la lista de conversaciones: un amigo o un grupo.
 *
 * Antes esto era solo un amigo, y el motivo está escrito más abajo:
 * una conversación ERA un amigo. Con los grupos hay dos cosas que se
 * parecen mucho y no son lo mismo, así que la fila lleva un `kind` y
 * lo que hace falta para PINTARLA —`title`, `hue`, `avatar`— ya
 * suelto, en vez de un `peer` que en un grupo no existe.
 *
 * Los dos campos que no aplican a un caso se rellenan con su valor
 * vacío en vez de borrarse, para que quien pinta no tenga que
 * comprobar nada antes de usarlos:
 *
 *   · `presence` sale `offline` en un grupo porque un grupo no está ni
 *     conectado ni desconectado —lo que está o no lo están sus
 *     miembros—, y quien lo pinte enseña el número de miembros en su
 *     lugar.
 *   · `members` sale vacío en un 1:1 porque ahí el otro piloto ya es
 *     `title`, y no hay dos nombres que poner.
 */
export interface Conversation {
  /** El id del otro piloto, o el del grupo. Es lo que se manda y lo que se consulta. */
  id: string;
  kind: "direct" | "group";
  /** Lo que dice la fila: el nombre del piloto, o el del grupo. */
  title: string;
  hue: ThemeId | null;
  avatar: PilotAvatar | null;
  presence: Presence;
  /** Solo en grupos: quién está dentro, para nombrar y colorear cada mensaje. */
  members: Pilot[];
  lastMessage: Message | null;
}

/**
 * Un hilo de grupo, y si se puede leer lo que había antes.
 *
 * `available` es `false` cuando el backend todavía no tiene
 * `GET /api/groups/:id/messages` —`docs/BACKEND-PEDIDO.md` §4—, y esa
 * es la razón de que el tipo exista en vez de devolver directamente
 * la lista: `available: false` con la lista vacía es una afirmación
 * falsa —«no hay mensajes»—, mientras que `false` con los mensajes que
 * han llegado por el socket en esta sesión es exactamente lo que sabe
 * el navegador.
 */
export interface GroupHistory {
  available: boolean;
  messages: Message[];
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

/** La última previa de una fila, o `null` si no la hay. */
function lastOf(value: unknown): Message | null {
  return value === null || value === undefined ? null : (toMessages([value])[0] ?? null);
}

/** La fila de un amigo. `null` si lo que llegó no es un piloto. */
function toDirect(peer: unknown, lastMessage: unknown): Conversation | null {
  const other = toPeer(peer);

  if (!other) return null;

  return {
    id: other.id,
    kind: "direct",
    title: other.name,
    hue: other.hue,
    avatar: other.avatar,
    presence: other.presence,
    members: [],
    lastMessage: lastOf(lastMessage),
  };
}

/** La fila de un grupo. `null` si lo que llegó no es un grupo. */
function toGroupRow(group: unknown, lastMessage: unknown): Conversation | null {
  const found = toGroup(group);

  if (!found) return null;

  /* Sin color y sin avatar, y no por pereza: un grupo no tiene un
     piloto que lo represente. Podría heredarse del primer miembro, y
     entonces el grupo cambiaría de color cada vez que cambiase la
     lista de miembros —que es justo cuando se está mirando—. La
     multitud tiene su propio icono y no necesita un acento. */
  return {
    id: found.id,
    kind: "group",
    title: found.name,
    hue: null,
    avatar: null,
    presence: "offline",
    members: found.members,
    lastMessage: lastOf(lastMessage),
  };
}

/* ══ LAS LLAMADAS ════════════════════════════════════════════ */

/**
 * Lo que `/api/chat/conversations` contesta.
 *
 * Dos listas y no una, porque las dos cosas no son la misma: una fila
 * trae un `peer` —un piloto— y la otra un `group`. Meter las dos en la
 * misma lista obligaría a preguntar en cada fila qué es esto, y una
 * lista en la que hay que preguntar qué es cada fila es una lista mal
 * hecha.
 */
interface ConversationsPayload {
  conversations?: { peer: unknown; lastMessage: unknown }[];
  groups?: { group: unknown; lastMessage: unknown }[];
}

/**
 * Las conversaciones de este piloto, de la más reciente a la más vieja.
 *
 * El orden no lo decide quien llama: sale de los mensajes. Es lo que hace
 * un chat de verdad —lo que acabas de escribir sube— y además evita que
 * haya un sitio donde el orden y la última hora se contradigan.
 *
 * Un amigo sin hilo legible sale igualmente, con la previa a `null`: es
 * un amigo, y la lista es de amigos. Lo mismo con un grupo. La ruta de
 * servidor ya se come los 404 por fila justamente para que esto no tenga
 * que decidir nada.
 */
export async function listConversations(): Promise<Conversation[]> {
  const payload = await ask<ConversationsPayload>("/api/chat/conversations");

  const direct = (Array.isArray(payload?.conversations) ? payload.conversations : []).map((row) =>
    toDirect(row?.peer, row?.lastMessage),
  );

  const groups = (Array.isArray(payload?.groups) ? payload.groups : []).map((row) =>
    toGroupRow(row?.group, row?.lastMessage),
  );

  const conversations = [...direct, ...groups].filter(
    (row): row is Conversation => row !== null,
  );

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
 * El historial de un grupo, y si se puede llegar a leerlo.
 *
 * No lanza un 404 como la de arriba porque aquí el 404 no es «no hay
 * mensajes» ni «no eres miembro»: es, sobre todo, «el backend todavía
 * no tiene esta ruta». Se devuelve dentro del resultado en vez de
 * dejar que sea una excepción, para que quien pinte pueda distinguir un
 * hilo que se puede leer de uno que no —y enseñar en los dos casos lo
 * que ha llegado.
 *
 * Y lo que ha llegado de verdad son los mensajes del socket, que no
 * están aquí: se fusionan igual que en el 1:1, con `mergeThread`. Eso
 * es lo que hace que un grupo se vea en vivo desde su primer mensaje
 * aunque el historial todavía no exista.
 */
export async function listGroupMessages(groupId: string): Promise<GroupHistory> {
  const payload = await ask<{ available?: unknown; messages?: unknown }>(
    `/api/groups/${encodeURIComponent(groupId)}/messages`,
  );

  return {
    /* Se lee como «no disponible» solo si el backend lo ha dicho. Sin
       el campo —una respuesta de otro sitio, un caso raro— se asume
       disponible: enseñar un aviso de que falta la ruta cuando la hay
       es peor que enseñarlo cuando falta. */
    available: payload?.available !== false,
    messages: toMessages(payload?.messages),
  };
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

/* ══ DÓNDE VA UN MENSAJE QUE LLEGA ═════════════════════════════
   Lo que entra por el socket no dice a qué columna pertenece, y hay
   dos hilos posibles. Estas dos funciones son las que lo dicen, y son
   las únicas: el `chat.tsx` y el widget no deciden nada, porque dos
   sitios decidiendo dónde va un mensaje son dos sitios donde uno de
   los dos acabará equivocado —y el síntoma es un mensaje que aparece
   en el hilo de otro, que es de las cosas más difíciles de ver sin
   saber que están mirando. */

/**
 * El hilo al que pertenece un mensaje que acaba de llegar.
 *
 * El backend manda `to` con el destinatario real, y ahí está la
 * respuesta: es el propio piloto cuando el mensaje es de un amigo, y
 * el UUID del GRUPO cuando es de un grupo. `from` no sirve —en un
 * grupo escribe cualquiera y todos los mensajes acabarían apilados en
 * el hilo de ese piloto—.
 *
 * Sin sesión conocida (`me === null`) no hay con qué comparar y se cae
 * al autor. Es lo que hacía todo el mundo antes de los grupos, y para
 * un mensaje de un amigo es la respuesta correcta: mientras se está
 * firmando la sesión, un mensaje de grupo simplemente no se sabe
 * colocar, y ese es un problema mucho menor que colocarlo donde no es.
 */
export function threadIdFor(message: Message, me: string | null): string {
  return me !== null && message.to !== me ? message.to : message.author;
}

/**
 * El piloto que escribió un mensaje del hilo abierto, o `null`.
 *
 * Solo hay algo que preguntar en un grupo: en un 1:1 el autor es la
 * persona de la cabecera y su nombre ya está escrito veinte píxeles
 * más arriba. Por eso en un hilo directo esto devuelve `null` en vez
 * de inventar un nombre —y quien lo pinte tiene que poder decir «no
 * hay nombre que poner», no «GRACE» en un mensaje de otra persona—.
 */
export function authorIn(conversation: Conversation, id: string): Pilot | null {
  return conversation.members.find((member) => member.id === id) ?? null;
}
