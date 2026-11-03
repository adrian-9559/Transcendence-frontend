import { readPilotAvatar, type PilotAvatar } from "@/data/eye";
import { isThemeId, type ThemeId } from "@/data/themes";

/**
 * Las formas del backend tal y como las ve quien las recibe, y los
 * normalizadores que las hacen soportables.
 *
 * Va en un módulo aparte de `social.ts` y de `lib/chat.ts` porque lo
 * necesitan los tres entornos en que el dato aparece: el servidor, que
 * pide al backend y reenvía; las rutas de la API, que lo montan otra
 * vez para el navegador; y el navegador, que es quien lo pinta. Si el
 * normalizador viviera en el cliente de servidor, el navegador
 * acabaría importando un módulo que habla con `node:crypto` por la
 * puerta de atrás; si viviera en el de cliente, el servidor tendría
 * que duplicarlo. Igual que `session-keys.ts` con la cookie.
 *
 * La regla es la misma en todas partes: el que recibe datos ajenos es
 * el que decide qué es un valor válido. Un `theme` que no esté en las
 * listas del proyecto no es un color raro, es un color que no existe,
 * y se descarta en la frontera —no se pinta y se nota—.
 */

/* ══ EL PILOT ══════════════════════════════════════════════════ */

/** Lo que el backend devuelve de un usuario: el modelo público (`User`). */
export interface WireUser {
  id: string;
  email: string;
  name: string | null;
  theme: unknown;
  avatar: unknown;
  avatarUrl?: unknown;
  avatar_url?: unknown;
  createdAt: string | null;
  lastSignInAt: string | null;
}

/**
 * Un piloto, ya normalizado, con lo justo para dibujarlo.
 *
 * `name` nunca es `null` aunque el backend lo dé: el nombre visible
 * vive en los metadatos del registro y las cuentas anteriores a ese
 * campo no lo tienen. Un piloto sin nombre tiene que ser algo que se
 * pueda leer, así que la cadena de Titanic es nombre → correo → id, y
 * las tres están siempre.
 *
 * `lastSeenAt` son milisegundos, ya convertidos: el backend manda ISO
 * 8601 y el resto del proyecto razona en `Date.now()`, que no habla
 * ISO. Convertirlo una vez aquí evita que cada sitio que lo pinte
 * tenga que acordarse de hacerlo.
 */
export interface Pilot {
  id: string;
  name: string;
  hue: ThemeId | null;
  avatar: PilotAvatar | null;
  avatarUrl: string | null;
  /** Último inicio de sesión en ms, o `null` si nunca entró. */
  lastSeenAt: number | null;
}

/** Un string no vacío, o `null`. */
function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Una fecha ISO a milisegundos, o `null`.
 *
 * `Date.parse` da `NaN` con una fecha que no es una fecha, y un `NaN`
 * que llega a un formateador de horas no sale por la puerta del
 * error: sale como «Invalid Date» en medio de una columna. Por eso el
 * `Number.isFinite` es parte del contrato y no un extra.
 */
function instant(value: unknown): number | null {
  if (typeof value !== "string" || value.length === 0) return null;

  const ms = Date.parse(value);

  return Number.isFinite(ms) ? ms : null;
}

/** El piloto que hay en `value`, o `null` si no es un piloto. */
export function toPilot(value: unknown): Pilot | null {
  if (typeof value !== "object" || value === null) return null;

  const user = value as Record<string, unknown>;

  /* Sin id no hay a quién escribirle. Todo lo demás se rellena: tirar
     la fila entera porque le falte el nombre sería borrar a un piloto
     que existe solo por no haber elegido uno. */
  const id = text(user.id);

  if (!id) return null;

  const email = typeof user.email === "string" ? user.email : "";
  const name = text(user.name);
  const avatar = readPilotAvatar(user.avatar);
  const avatarUrl = text(user.avatarUrl) ?? text(user.avatar_url);

  return {
    id,
    name: name ?? (email || id),
    hue: avatar?.color ?? (isThemeId(user.theme) ? user.theme : null),
    avatar,
    avatarUrl,
    lastSeenAt: instant(user.lastSignInAt),
  };
}

/** Una lista de pilotos, sin las filas que no lo son. */
export function toPilots(value: unknown): Pilot[] {
  if (!Array.isArray(value)) return [];

  return value
    .map(toPilot)
    .filter((pilot): pilot is Pilot => pilot !== null);
}

/* ══ LOS GRUPOS ═════════════════════════════════════════════ */

/**
 * Un grupo de chat, tal y como lo devuelve el backend (`ChatGroup`).
 *
 * `members` viene ya enriquecido —son `User` enteros, no ids—, igual
 * que `friends` en `GET /api/friends`, y por eso se normaliza con el
 * mismo `toPilot` y no con un normalizador nuevo: dos reglas para
 * decidir qué es un piloto es exactamente como un usuario aparece con
 * color en la lista de amigos y sin él en la de miembros.
 */
export interface WireGroup {
  id: string;
  name: unknown;
  members: unknown;
  createdAt: string | null;
  /**
   * Quién es el admin del grupo, si el backend lo dice.
   *
   * Es lo único que permite saber quién es el admin de un grupo. La
   * columna en la base de datos es `created_by`, pero el campo del
   * `ChatGroup` que manda el backend se llama `adminId`, y es el que hay
   * que leer. Sin él, `null`: nadie parece admin, que es distinto de
   * «todos lo son» —ver `toGroup`—.
   */
  adminId: unknown;
}

/**
 * Un grupo, ya normalizado.
 *
 * `members` no lleva al propio usuario fuera: quien lista sus grupos
 * forma parte de ellos, y el backend se encarga de incluirlo —lo crea
 * él mismo—. Quien pinte tiene que poder contarlos sin excluirse, y
 * ese es también el número que dice «cuántos somos».
 */
export interface Group {
  id: string;
  name: string;
  members: Pilot[];
  /** Cuándo se creó, en ms, o `null` si el backend no lo dice. */
  createdAt: number | null;
  /**
   * El id del piloto que lo creó, o `null` si el backend no lo dice.
   *
   * Es el admin del grupo: solo él puede expulsar y borrar. Que sea
   * `null` no significa «cualquiera es admin», significa «nadie se
   * reconoce como admin», y por eso los controles de admin no salen
   * hasta que el backend empiece a mandarlo.
   */
  adminId: string | null;
}

/** El grupo que hay en `value`, o `null` si no es un grupo. */
export function toGroup(value: unknown): Group | null {
  if (typeof value !== "object" || value === null) return null;

  const group = value as Record<string, unknown>;
  const id = text(group.id);

  if (!id) return null;

  /* El backend obliga a que el nombre tenga de 1 a 50 caracteres, así
     que el nombre vacío no debería llegar. Si llega, se cae al id en
     vez de a un `""`: una fila sin nombre no se puede ni leer ni
     distinguir de un hueco en la lista. */
  const name = text(group.name) ?? id;

  /* Los miembros que no son pilotos se descartan y los que no llegan no
     rompen nada: un grupo con la lista vacía se sigue abriendo y se
     sigue viendo el número de miembros que se pueda saber. */
  return {
    id,
    name,
    members: toPilots(group.members),
    createdAt: instant(group.createdAt),
    /* El backend manda `adminId`. Sin él, `null`: nadie es admin, que es
       distinto de «todos lo son». */
    adminId: text(group.adminId),
  };
}

/** Una lista de grupos, sin los que no se pueden pintar. */
export function toGroups(value: unknown): Group[] {
  if (!Array.isArray(value)) return [];

  return value
    .map(toGroup)
    .filter((group): group is Group => group !== null);
}

/* ══ LOS MENSAJES ══════════════════════════════════════════════ */

/**
 * Una fila de `messages`, tal y como la devuelve el backend.
 *
 * `to` es el otro extremo del hilo, y no siempre es un piloto: en un
 * mensaje de grupo es el UUID del grupo. Es el dato que dice en qué
 * columna va un mensaje, así que no es opcional aunque el normalizador
 * sepa qué hacer si falta —ver `toMessage`—.
 */
export interface WireMessage {
  id: string;
  /** El id del piloto que lo escribió. */
  from: string;
  /** El id del destinatario: otro piloto, o un grupo. */
  to: string | null;
  body: string;
  /** ISO 8601. */
  at: string;
}

/**
 * Un mensaje, ya normalizado.
 *
 * `state` no viene del backend y no puede venir: los mensajes del
 * servidor están guardados y son inmutables —`CHAT.md` §1 dice que no
 * hay editar, borrar ni acuses de lectura—, así que uno que llega por
 * red está siempre `sent`. Los otros dos los pone el cliente durante
 * un instante: `pending` mientras se espera la confirmación del socket
 * y `failed` si nunca llegó, que es un estado que el placeholder no
 * tenía y que sin red no podía existir.
 */
export interface Message {
  id: string;
  author: string;
  /**
   * El otro extremo del hilo: el piloto al que fue, o el GRUPO.
   *
   * Lo trae porque es lo único que dice dónde va un mensaje que llega
   * en vivo: `author` no vale para eso —en un grupo escribe cualquiera
   * y todos los mensajes acabarían en el mismo hilo—. Ver
   * `threadIdFor` de `lib/chat.ts`.
   */
  to: string;
  text: string;
  /** Milisegundos, ya en la unidad con la que `Date` razona. */
  sentAt: number;
  state: "pending" | "sent" | "failed";
}

/** Un mensaje de la API, o `null` si no se puede pintar. */
export function toMessage(value: unknown): Message | null {
  if (typeof value !== "object" || value === null) return null;

  const message = value as Record<string, unknown>;
  const id = text(message.id);
  const author = text(message.from);
  const body = text(message.body);

  if (!id || !author || !body) return null;

  return {
    id,
    author,
    /* Sin `to` se supone que el mensaje es para quien lo escribió, que
       es lo que significaba antes de que existieran los grupos. Es una
       suposición —un mensaje de grupo sin destino no se puede colocar
       en ninguna columna— pero deja el mensaje en un hilo en vez de
       tirarlo, y hay un caso en que es la correcta de verdad: el
       mensaje optimista, que se pinta en el hilo que se está
       escribiendo y no sale del navegador hasta que el socket lo
       confirma. */
    to: text(message.to) ?? author,
    text: body,
    /* Una fecha que no es una fecha es 0 —enero de 1970—: se pinta
       mal pero no rompe nada, mientras que un `NaN` revolviendo el
       formateo de media columna sí. */
    sentAt: instant(message.at) ?? 0,
    state: "sent",
  };
}

/** Una lista de mensajes, sin los que no se pueden pintar. */
export function toMessages(value: unknown): Message[] {
  if (!Array.isArray(value)) return [];

  return value
    .map(toMessage)
    .filter((message): message is Message => message !== null);
}