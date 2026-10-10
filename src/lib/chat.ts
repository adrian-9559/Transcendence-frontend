/**
 * El contrato del chat, y de momento también su implementación.
 *
 * Cuatro funciones y cuatro tipos, y son los mismos que tendrá el módulo
 * del backend. La idea es que esta sea la ÚNICA capa que habrá que tocar
 * cuando exista: la página y los componentes no saben de dónde salen los
 * mensajes, solo piden. Cambiar «estos hilos salen de aquí» por «estos
 * hilos salen de la API» no debería mover ni un JSX.
 *
 * Lo que responderá el backend, cuando llegue:
 *
 *   POST /api/chat/conversations               → Conversation[]
 *   GET  /api/chat/conversations/[id]/messages → Message[]
 *   POST /api/chat/conversations/[id]/messages → Message   (el confirmado)
 *   POST /api/chat/conversations/[id]/read     → void
 *
 * Y lo mismo que en `api.ts`, del que este módulo es hermano: el backend
 * contesta siempre con el sobre `{ success, data, error }`, así que lo
 * normaliza esta capa una sola vez, igual que lo normaliza aquella.
 *
 * ── POR QUÉ ES `async` SI NO HAY RED ──────────────────────────
 * Porque tiene que serlo cuando sí la haya. Si esto devolviera un array
 * de golpe, `useEffect` lo pinta en el primer fotograma y no hay forma
 * honesta de meter el «cargando» en medio después sin reescribir el
 * componente. Devolviendo una promesa, la pantalla de carga existe desde
 * el día uno y hoy lo único que se pierde es el retardo.
 */

import {
  conversationSeeds,
  peers,
  threadSeeds,
  type ConversationSeed,
} from "@/data/chat";
import { readPilotAvatar, type PilotAvatar } from "@/data/eye";
import { isThemeId, type ThemeId } from "@/data/themes";

/* ══ LOS TIPOS ═══════════════════════════════════════════════
   Son la forma pública de la que habla el contrato de arriba, y no
   se filtran detalles de cómo se guarda nada: un mensaje es un
   autor, un texto y una hora, y no lleva un `read_at` que el
   placeholder no sabe rellenar. Cuando el backend lo traiga, el
   campo entra aquí y la interfaz lo empieza a usar. */

/** Cuánto de aquí está el otro piloto. */
export type Presence = "online" | "recently" | "offline";

/**
 * La otra persona de una conversación.
 *
 * Lo mínimo para dibujarla: un nombre, un avatar y un color. El color es
 * un `ThemeId` —uno de los siete acentos del proyecto— y no un color
 * suelto, para que la multitud del chat no pueda inventarse tonos que no
 * existen en la paleta. `null` significa que nunca eligió ninguno y se
 * dibuja con el acento de la página.
 *
 * El avatar tampoco es opcional de verdad: `readPilotAvatar` devuelve
 * `null` ante cualquier cosa que no sea un par válido de forma y ojos, y
 * ese `null` es un piloto que se dibuja con los valores por defecto, no
 * un hueco. Alguien sin avatar tiene que ser algo que se pueda pinchar.
 */
export interface Peer {
  id: string;
  name: string;
  hue: ThemeId | null;
  avatar: PilotAvatar | null;
  presence: Presence;
}

/** Un mensaje, de quien sea. */
export interface Message {
  id: string;
  /** El id del piloto que lo escribió. */
  author: string;
  text: string;
  /** Milisegundos, ya en la unidad con la que `Date` razona. */
  sentAt: number;
  /**
   * `pending` solo existe en el cliente y solo un instante: lo pone el
   * envío optimista para que el mensaje se vea salir, y lo cambia el
   * confirmado que devuelve `sendMessage`. Un backend nunca manda uno.
   */
  state: "pending" | "sent";
}

/** Una conversación: el piloto y lo último que hay en el hilo. */
export interface Conversation {
  id: string;
  peer: Peer;
  lastMessage: Message | null;
  unread: number;
}

/* ══ NORMALIZAR ═════════════════════════════════════════════
   Los valores válidos de la presencia y del avatar están escritos
   dos veces, aquí y en los del backend, y esa duplicación se rompe
   sola en cuanto uno de los dos lados añade un valor. El que recibe
   datos ajenos es el que tiene que comprobar que lo que le llega es
   de su lista: un valor desconocido no es un estado, es basura.

   Es el mismo reparto que hace `session-keys.ts` con el usuario, y por
   el mismo motivo: los dos normalizadores tienen que decir lo mismo, o el
   perfil y el chat acaban mostrando campos distintos del mismo usuario. */

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isPresence(value: unknown): value is Presence {
  return value === "online" || value === "recently" || value === "offline";
}

function toPeer(value: unknown): Peer | null {
  if (typeof value !== "object" || value === null) return null;

  const peer = value as Record<string, unknown>;
  const id = text(peer.id);

  /* Sin id no hay a quién escribirle. El nombre es lo que se pinta y
     un piloto sin él es raro, pero no es un motivo para tirar la
     conversación entera: cae al id. */
  if (!id) return null;

  return {
    id,
    name: text(peer.name) ?? id,
    hue: isThemeId(peer.hue) ? peer.hue : null,
    avatar: readPilotAvatar(peer.avatar),
    presence: isPresence(peer.presence) ? peer.presence : "offline",
  };
}

function toMessage(value: unknown): Message | null {
  if (typeof value !== "object" || value === null) return null;

  const message = value as Record<string, unknown>;
  const id = text(message.id);
  const author = text(message.author);
  const body = text(message.text);

  if (!id || !author || !body) return null;

  return {
    id,
    author,
    text: body,
    /* Una fecha que no es un número es cero, que es 1970: se pinta mal
       pero no rompe nada. Un mensaje sin fecha es raro; es mejor eso que
       un `NaN` revolviendo el formateo de media columna. */
    sentAt:
      typeof message.sentAt === "number" && Number.isFinite(message.sentAt)
        ? message.sentAt
        : 0,
    state: message.state === "pending" ? "pending" : "sent",
  };
}

function toConversation(value: unknown, lastMessage: Message | null): Conversation | null {
  if (typeof value !== "object" || value === null) return null;

  const seed = value as ConversationSeed;
  const peer = toPeer(seed.peer);
  const id = text(seed.id);

  if (!peer || !id) return null;

  return {
    id,
    peer,
    lastMessage,
    unread:
      typeof seed.unread === "number" && seed.unread > 0 ? Math.floor(seed.unread) : 0,
  };
}

/* ══ EL ALMACÉN DE MENTIRA ══════════════════════════════════
   Vive aquí y no en `data/chat.ts` porque no es semilla: es lo que
   se ha escrito durante esta sesión. La semilla son los hilos de
   allí; esto es «la semilla más lo que he mandado», y tiene que
   sobrevivir a que cambies de conversación y vuelvas — que es justo
   lo que un estado dentro de un componente no garantiza. */

const store = new Map<string, Message[]>();
const unread = new Map<string, number>();

/** Un hilo, sembrado la primera vez que se pide y ya escrito después. */
function thread(id: string): Message[] {
  let messages = store.get(id);

  if (!messages) {
    /* El `id` lo pone aquí y no la semilla. Escribirlos a mano en las
       veinte líneas de `data/chat.ts` sería ruido —una lista de veinte
       identificadores que nadie lee nunca—, pero hacerlos aquí es
       también lo que los obliga a existir: un mensaje sin id es basura
       para `toMessage`, y esa es exactamente la clase de cosa que este
       módulo tiene que saber descartar. */
    messages = (threadSeeds[id] ?? [])
      .map((seed, at) => toMessage({ id: `${id}#${at}`, ...seed, state: "sent" }))
      .filter((message): message is Message => message !== null);
    store.set(id, messages);
  }

  return messages;
}

/** Lo último que hay en un hilo, para la vista previa de la lista. */
function lastOf(id: string): Message | null {
  const messages = thread(id);
  return messages.length > 0 ? messages[messages.length - 1] : null;
}

/* ══ LAS CUATRO LLAMADAS ════════════════════════════════════ */

/**
 * El retardo del placeholder.
 *
 * No es adorno: sin él la pantalla aparece ya pintada y no se llega a ver
 * nunca el estado de carga, que es uno de los tres que hay que diseñar.
 * Con él se ve, y cuando la latencia sea de red de verdad seguirá viéndose.
 */
const LATENCY = 380;

function settle<T>(value: T, ms = LATENCY): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

/**
 * Las conversaciones de este piloto, de la más reciente a la más vieja.
 *
 * El orden no lo decide quien llama: sale de los mensajes. Es lo que hace
 * un chat de verdad —lo que acabas de escribir sube— y además evita que
 * haya un sitio donde el orden y la última hora se contradigan.
 */
export async function listConversations(): Promise<Conversation[]> {
  const rows: Conversation[] = [];

  for (const seed of conversationSeeds) {
    const conversation = toConversation(seed, lastOf(seed.id));

    if (!conversation) continue;

    /* El contador de no leídos también es estado de sesión, y por eso
       vive aquí y no se queda en el `unread` de la semilla: se
       descuenta al abrir la conversación y no al mandar. */
    if (!unread.has(seed.id)) unread.set(seed.id, conversation.unread);
    conversation.unread = unread.get(seed.id) ?? 0;

    rows.push(conversation);
  }

  rows.sort((a, b) => (b.lastMessage?.sentAt ?? 0) - (a.lastMessage?.sentAt ?? 0));

  return settle(rows);
}

/**
 * Los mensajes de una conversación, del más antiguo al más reciente.
 *
 * Siempre en ese orden y siempre la lista completa. Un chat que devuelve
 * «los mensajes desde tal punto» obliga a que quien llama lleve la cuenta
 * de por dónde iba, y esa cuenta se equivoca en cuanto la página se
 * recarga a mitad de camino.
 */
export async function listMessages(conversationId: string): Promise<Message[]> {
  return settle([...thread(conversationId)]);
}

/**
 * Manda un mensaje y devuelve el que el servidor confirma.
 *
 * El optimista —el que ve el que escribe— lo pone quien llama, con el `id`
 * que se le ocurra y en estado `pending`. Esta función devuelve otro `id`,
 * el del servidor, y a partir de ahí manda el del servidor: si los dos no
 * coinciden, al recargar la página el mensaje que sigue en el hilo es
 * distinto del que se había escrito, y el que escribió no aparece nunca.
 *
 * Se lanza —en vez de devolver `null`— cuando no hay texto: es una llamada
 * que no debería hacerse, y eso es un fallo de programación, que se dice
 * con un `throw` y no con un valor.
 */
export async function sendMessage(conversationId: string, body: string): Promise<Message> {
  const trimmed = body.trim();

  if (!trimmed) throw new Error("EMPTY_MESSAGE");

  const message = toMessage({
    id: `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    author: "me",
    text: trimmed,
    sentAt: Date.now(),
    state: "sent",
  });

  /* `toMessage` sobre algo que se acaba de construir no puede fallar, y
     aun así no se puede dar por hecho: si algún día este archivo deja de
     ser el dueño del formato, un `null` aquí sería un hueco en medio del
     hilo y ningún error en ninguna parte. */
  if (!message) throw new Error("BAD_MESSAGE");

  thread(conversationId).push(message);

  return settle(message, LATENCY * 1.6);
}

/**
 * Marca una conversación como leída.
 *
 * Va aparte y no como parte del listado porque abrir una conversación es
 * una acción, y qué se cuenta como leído es una decisión que no debería
 * estar repartida por todos los que llaman.
 */
export async function markConversationRead(conversationId: string): Promise<void> {
  unread.set(conversationId, 0);
  return settle(undefined, 120);
}

/** Los pilotos conocidos, para cuando exista la pantalla de amigos. */
export async function listPeers(): Promise<Peer[]> {
  return settle(
    peers
      .map(toPeer)
      .filter((peer): peer is Peer => peer !== null),
  );
}
