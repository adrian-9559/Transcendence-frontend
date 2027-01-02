import { ApiError, apiBase, bearer, call, jsonBearer, publicApiBase } from "@/lib/api-client";
import type { WireGroup, WireMessage, WireUser } from "@/lib/social-wire";

/**
 * El cliente de amigos y chat contra el backend, desde el servidor.
 *
 * Hermano de `api.ts` y con el mismo reparto: las rutas del navegador
 * abren la cookie cifrada, sacan el access token de ahí y llaman con
 * él. El navegador nunca habla con el backend directamente para esto —
  la única excepción es el WebSocket, que no puede hacer otherwise—,
 * así que nada de este módulo debe acabar en un bundle de navegador.
 *
 * Lo que se le pide al backend es lo que hay hoy:
 *
 *   GET    /api/friends                     → { friends, incoming, outgoing }
 *   POST   /api/friends                     → { friendship, friend }
 *   POST   /api/friends/:userId/accept      → { friendship, friend }
 *   DELETE /api/friends/:userId             → { removed: true }
 *   GET    /api/chat/:userId/messages       → { messages: [...] }
 *   POST   /api/groups                      → ChatGroup
 *   GET    /api/groups                      → { groups: [...] }
 *   POST   /api/groups/:groupId/members     → ChatGroup
 *   DELETE /api/groups/:groupId/members/:userId → { removed: true }
 *   DELETE /api/groups/:groupId             → { deleted: true }
 *   GET    /api/users?search=               → { users: [...] }   ← aún no existe
 *   GET    /api/groups/:groupId/messages    → { messages: [...] } ← aún no existe
 *
 * Las dos de `GET` que faltan se traducen igual: un 404 se devuelve
 * como `null` —no se lanza— para quien lo llama lo pinte como «todavía
 * no está disponible» en vez de como un fallo. Ningún otro fallo se
 * traduce así: un 503 es un 503 y tiene que verse como un 503. El
 * `DELETE /api/groups/:groupId` NO se traduce: su 404 es un error de
 * verdad —el grupo no existe o no se es miembro— y hay que enseñarlo.
 * Ver `docs/BACKEND-PEDIDO.md`.
 */

/** Un UUID, o `null`. Lo que el backend acepta en `:userId` y `friendId`. */
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUserId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/**
 * Los tres grupos de `GET /api/friends`.
 *
 * Se devuelven como vienen, sin normalizar: la normalización la hace
 * el navegador con `toPilots`, y hacerlo aquí y otra vez allí sería
 * tener dos reglas para decidir qué es un piloto, que es justo como
 * la mitad de la lista acaba vacía sin que nadie sepa por qué.
 */
export interface RawFriends {
  friends: WireUser[];
  incoming: WireUser[];
  outgoing: WireUser[];
}

/**
 * Una lista de filas, o `[]`.
 *
 * Todo lo que devuelve `GET` viene en lista: `friends`, `incoming`,
 * `users`, `messages`, `groups`. Lo que viene en POST —`friend`, un
 * grupo— es UN objeto, y por eso tiene su propio lector: pasar un
 * objeto por aquí devolvía una lista vacía sin avisar, que es como un
 * `POST` que funcionaba acababa en un 502 en la ruta sin que nadie
 * supiera por qué.
 *
 * El tipo se pone en cada llamada en vez de deducirse: no hay nada en
 * el argumento de donde sacarlo, y un `unknown[]` que se cuela en una
 * respuesta del backend acaba en un `.map` de más abajo con un
 * `any` debajo.
 */
function rows<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** Una fila suelta, o `null`. Para los `POST`, que devuelven un objeto. */
function one<T>(value: unknown): T | null {
  return typeof value === "object" && value !== null ? (value as T) : null;
}

export async function apiListFriends(accessToken: string): Promise<RawFriends> {
  const data = await call<Record<string, unknown>>("/api/friends", {
    headers: bearer(accessToken),
  });

  return {
    friends: rows<WireUser>(data?.friends),
    incoming: rows<WireUser>(data?.incoming),
    outgoing: rows<WireUser>(data?.outgoing),
  };
}

/**
 * `GET /api/users?search=` —Endpoint que el backend todavía no tiene.
 *
 * Se devuelve `null` —no se lanza— cuando el backend responde 404, y
 * eso es lo que le dice a la pantalla de amigos que la búsqueda no está
 * disponible todavía. Ningún otro fallo se traduce así: un 503 es un 503
 * y tiene que verse como un 503, no disfrazado de «todavía no está».
 */
export async function apiSearchUsers(
  accessToken: string,
  query: string,
): Promise<WireUser[] | null> {
  const search = encodeURIComponent(query);

  try {
    const data = await call<Record<string, unknown>>(
      `/api/users?search=${search}&limit=20`,
      { headers: bearer(accessToken) },
    );

    return rows<WireUser>(data?.users);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }

    throw error;
  }
}

/**
 * `POST /api/friends` — la solicitud, o la aceptación si era cruzada.
 *
 * Devuelve el `User` DEL BACKEND, crudo, y no un `Pilot` ya
 * normalizado. Es lo mismo que hace `apiListFriends` y por el mismo
 * motivo: normalizar aquí y otra vez en el navegador deja el objeto en
 * una forma que no es ninguna de las dos —con `hue` en vez de
 * `theme`— y el segundo normalizador no encuentra los campos, se los
 * pone a `null` y el piloto recién añadido aparece sin su color hasta
 * que se recarga. La normalización es de quien recibe, y quien recibe
 * es siempre el navegador.
 */
export async function apiAddFriend(
  accessToken: string,
  friendId: string,
): Promise<WireUser | null> {
  const data = await call<Record<string, unknown>>("/api/friends", {
    method: "POST",
    headers: jsonBearer(accessToken),
    body: JSON.stringify({ friendId }),
  });

  return one<WireUser>(data?.friend);
}

/** `POST /api/friends/:userId/accept`. Crudo, por lo mismo que arriba. */
export async function apiAcceptFriend(
  accessToken: string,
  userId: string,
): Promise<WireUser | null> {
  const data = await call<Record<string, unknown>>(
    `/api/friends/${userId}/accept`,
    { method: "POST", headers: bearer(accessToken) },
  );

  return one<WireUser>(data?.friend);
}

/** `DELETE /api/friends/:userId` — rechaza, cancela o deshace. */
export async function apiRemoveFriend(
  accessToken: string,
  userId: string,
): Promise<void> {
  await call<Record<string, unknown>>(`/api/friends/${userId}`, {
    method: "DELETE",
    headers: bearer(accessToken),
  });
}

/** `GET /api/chat/:userId/messages` — el hilo, en ascendente. */
export async function apiChatHistory(
  accessToken: string,
  userId: string,
  query: { before?: string; limit?: number } = {},
): Promise<WireMessage[]> {
  const params = new URLSearchParams();

  if (query.before) params.set("before", query.before);
  if (query.limit !== undefined) params.set("limit", String(query.limit));

  const suffix = params.size > 0 ? `?${params}` : "";
  const data = await call<Record<string, unknown>>(
    `/api/chat/${userId}/messages${suffix}`,
    { headers: bearer(accessToken) },
  );

  return rows<WireMessage>(data?.messages);
}

/* ══ LOS GRUPOS ═════════════════════════════════════════════════
   Los grupos llegan ya montados —con sus miembros enriquecidos— en las
   cuatro rutas de `groups.routes.ts`. No hay ninguna regla de este
   lado: el backend decide quién está dentro de qué, y aquí solo se
   pide y se devuelve. Lo único que hay que validar es lo de siempre:
   que lo que llega se parece a lo que se esperaba. */

/**
 * Un id de grupo válido.
 *
 * Es un UUID como el de un piloto, así que la comprobación es la misma
 * —y por eso la delega en lugar de tener una segunda copia de la
 * expresión regular—. Existe con otro nombre para que quien valida un
 * `:groupId` no tenga que escribir `isUserId(groupId)`, que se lee
 * como si se estuviera preguntando por una persona.
 */
export function isGroupId(value: unknown): value is string {
  return isUserId(value);
}

/** `GET /api/groups` — los grupos donde participa este piloto. */
export async function apiListGroups(accessToken: string): Promise<WireGroup[]> {
  const data = await call<Record<string, unknown>>("/api/groups", {
    headers: bearer(accessToken),
  });

  return rows<WireGroup>(data?.groups);
}

/**
 * `POST /api/groups` — `{ name, memberIds }`.
 *
 * Devuelve el `ChatGroup` DEL BACKEND, crudo, por el mismo motivo que
 * `apiAddFriend`: la normalización es de quien recibe, y quien recibe
 * es el navegador.
 *
 * El creador entra solo y el backend lo añade siempre, así que no hace
 * falta mandarlo en `memberIds` —y mandarlo no rompe nada, porque allí
 * se descarta—.
 */
export async function apiCreateGroup(
  accessToken: string,
  name: string,
  memberIds: string[],
): Promise<WireGroup | null> {
  const data = await call<Record<string, unknown>>("/api/groups", {
    method: "POST",
    headers: jsonBearer(accessToken),
    body: JSON.stringify({ name, memberIds }),
  });

  return one<WireGroup>(data);
}

/** `POST /api/groups/:groupId/members` con `{ userId }`. Idempotente. */
export async function apiAddGroupMember(
  accessToken: string,
  groupId: string,
  userId: string,
): Promise<WireGroup | null> {
  const data = await call<Record<string, unknown>>(`/api/groups/${groupId}/members`, {
    method: "POST",
    headers: jsonBearer(accessToken),
    body: JSON.stringify({ userId }),
  });

  return one<WireGroup>(data);
}

/**
 * `DELETE /api/groups/:groupId/members/:userId` — sacar a alguien o
 * salir uno mismo.
 *
 * Es la misma ruta para las dos cosas y por eso no hay dos funciones:
 * salir es llamar con el UUID propio, y quien la llama está haciendo
 * una sola cosa —quitar a alguien de un grupo— de las dos formas
 * posibles. El backend responde 200 aunque el usuario no estuviera
 * dentro, así que un doble clic no produce un error de mentira.
 */
export async function apiRemoveGroupMember(
  accessToken: string,
  groupId: string,
  userId: string,
): Promise<void> {
  await call<Record<string, unknown>>(`/api/groups/${groupId}/members/${userId}`, {
    method: "DELETE",
    headers: bearer(accessToken),
  });
}

/**
 * `DELETE /api/groups/:groupId` — borrar el grupo entero.
 *
 * Solo el creador puede borrar, y eso lo decide el backend: aquí no hay
 * forma de saberlo porque el navegador no guarda quién creó cada grupo.
 * El 403 de «no eres el admin» y el 404 de «no estás en el grupo» no se
 * traducen a `null` —un borrado que no ha pasado no se puede pintar
 * como «hecho»—, así que la pantalla los enseña como lo que son.
 */
export async function apiDeleteGroup(
  accessToken: string,
  groupId: string,
): Promise<void> {
  await call<Record<string, unknown>>(`/api/groups/${groupId}`, {
    method: "DELETE",
    headers: bearer(accessToken),
  });
}

/**
 * `GET /api/groups/:groupId/messages` — el historial de un grupo.
 *
 * ESTA RUTA TODAVÍA NO ESTÁ EN EL BACKEND. Devuelve `null` cuando el
 * backend responde 404, y ese `null` es la diferencia entre «este
 * grupo no tiene mensajes» y «no hay forma de saberlo todavía»: lo
 * segundo no se puede pintar como un hilo vacío, porque un hilo vacío
 * afirma algo sobre el mundo que nadie ha comprobado.
 *
 * Ojo con lo que significa el 404 aquí, porque es ambiguo: la misma
 * respuesta la daría «no eres miembro de este grupo». Se traduce igual
 * en los dos casos, y está bien —un grupo del que no se es miembro no
 * tiene historial legible tampoco—, pero no se puede usar para
 * distinguir una cosa de la otra.
 */
export async function apiGroupHistory(
  accessToken: string,
  groupId: string,
  query: { before?: string; limit?: number } = {},
): Promise<WireMessage[] | null> {
  const params = new URLSearchParams();

  if (query.before) params.set("before", query.before);
  if (query.limit !== undefined) params.set("limit", String(query.limit));

  const suffix = params.size > 0 ? `?${params}` : "";

  try {
    const data = await call<Record<string, unknown>>(
      `/api/groups/${groupId}/messages${suffix}`,
      { headers: bearer(accessToken) },
    );

    return rows<WireMessage>(data?.messages);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }

    throw error;
  }
}

/**
 * La URL del WebSocket de chat, derivada de la del backend.
 *
 * `https` → `wss` y `http` → `ws`, y el resto de la URL se respeta
 * tal cual. Es la traducción que hace falta porque el gateway vive en
 * el MISMO servidor y el MISMO puerto que la API —`chat.gateway.ts`
 * engancha `ws` al servidor HTTP con `path: "/api/chat"`—, así que no
 * hay un host aparte que configurar ni que acordarse.
 *
 * `NEXT_PUBLIC_API_URL` es de servidor —el token vive en una cookie
 * `httpOnly`—, pero el navegador necesita esta URL para abrir el
 * socket. Por eso no se lee en el cliente: la devuelve
 * `/api/chat/token`, que es la ruta que ya está abriendo la cookie.
 */
export function chatSocketUrl(): string {
  /* La URL pública (la del navegador), no la interna de servidor:
     en Docker el socket lo abre el navegador contra localhost:3000. */
  const base = publicApiBase();

  return `${base.replace(/^http/i, (scheme) => (scheme === "https" ? "wss" : "ws"))}/api/chat`;
}