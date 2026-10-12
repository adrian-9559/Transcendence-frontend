import { ApiError, apiBase, bearer, call, jsonBearer } from "@/lib/api-client";
import type { WireMessage, WireUser } from "@/lib/social-wire";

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
 *   GET    /api/users?search=               → { users: [...] }   ← aún no existe
 *
 * La búsqueda es la única que no está en el backend. Se pide con el
 * nombre que tendría y el 404 se traduce a un estado de interfaz —"la
 * búsqueda todavía no está disponible"— en vez de fallar, para que la
 * pantalla se pueda dejar terminada sin que aparezca como un error.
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
 * `users`, `messages`. Lo que viene en POST —`friend`— es UN objeto,
 * y por eso tiene su propio lector: pasar un objeto por aquí devolvía
 * una lista vacía sin avisar, que es como un `POST` que funcionaba
 * acababa en un 502 en la ruta sin que nadie supiera por qué.
 */
function rows(value: unknown): WireUser[] {
  return Array.isArray(value) ? (value as WireUser[]) : [];
}

/** Una fila suelta, o `null`. Para los `POST`, que devuelven un objeto. */
function one(value: unknown): WireUser | null {
  return typeof value === "object" && value !== null ? (value as WireUser) : null;
}

export async function apiListFriends(accessToken: string): Promise<RawFriends> {
  const data = await call<Record<string, unknown>>("/api/friends", {
    headers: bearer(accessToken),
  });

  return {
    friends: rows(data?.friends),
    incoming: rows(data?.incoming),
    outgoing: rows(data?.outgoing),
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

    return rows(data?.users);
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

  return one(data?.friend);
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

  return one(data?.friend);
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

  return rows(data?.messages) as unknown as WireMessage[];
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
  const base = apiBase();

  return `${base.replace(/^http/i, (scheme) => (scheme === "https" ? "wss" : "ws"))}/api/chat`;
}