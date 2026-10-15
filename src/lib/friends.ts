"use client";

import { ask } from "@/lib/bridge";
import { toPilots, type Pilot } from "@/lib/social-wire";

/**
 * El cliente de la pantalla de amigos, desde el navegador.
 *
 * No pide nunca al backend: pide a las rutas de este sitio, que abren
 * la cookie cifrada, sacan el access token de ahí y llaman por él. El
 * token no sale nunca de la cookie —salvo el puente del WebSocket, que
 * tiene su propia nota en `/api/chat/token`—, y por eso el navegador
 * no necesita saber nada de autenticación para añadir a alguien.
 *
 * Y los tres grupos que se pintan —amigos, entrantes, salientes— son
 * los tres que devuelve `GET /api/friends`, sin regla ninguna de este
 * lado. Esa es la ventaja de apoyarse en lo que el backend ya agrupa:
 * no hay dos listas que se puedan desincronizar porque solo hay una.
 */

/** Lo que hay en la pantalla de amigos, tal y como lo cuenta el backend. */
export interface Circle {
  /** Aceptados. Se puede hablar con ellos y deshacer la amistad. */
  friends: Pilot[];
  /** Solicitudes que te han hecho. Se aceptan o se rechazan. */
  incoming: Pilot[];
  /** Solicitudes que has hecho. Se cancelan. */
  outgoing: Pilot[];
}

/**
 * El resultado de una búsqueda, y por qué son tres y no dos.
 *
 * Lo que NO puede ser esto es un resultado vacío: una lista sin filas
 * afirma que no hay nadie con ese nombre —una afirmación sobre el
 * mundo— y hay tres caminos muy distintos que llegan a ella sin que esa
 * afirmación sea cierta:
 *
 *   ok      → la búsqueda funcionó. Si no hay filas, es que de verdad no
 *              hay nadie con ese nombre. Esto es lo único que autoriza a
 *              decirlo.
 *   missing → el backend no tiene ruta de búsqueda. Se le pidió una y no
 *              existe todavía.
 *   failed  → la ruta existe y la petición se ha roto: el backend ha
 *              caído, ha devuelto un 500, no hay red. Aquí NADIE puede
 *              afirmar que el nombre no existe, porque no se ha
 *              buscado. Es un fallo, y se enseña como un fallo.
 *
 * `failed` existe porque esto se confundió antes: la ruta del navegador
 * devolvía un 503 y el componente, para no guardar un estado de error,
 * pintaba la lista vacía con su «NOBODY WITH THAT NAME». Traducía «no
 * he podido buscar» por «no he encontrado a nadie», que es justo la
 * clase de mentira que hace dudar de la base de datos entera cuando lo
 * que está roto es un endpoint.
 */
export type SearchResult =
  | { status: "ok"; users: Pilot[] }
  | { status: "missing" }
  | { status: "failed"; message: string };

interface RawCircle {
  friends?: unknown;
  incoming?: unknown;
  outgoing?: unknown;
}

/** `GET /api/friends` — los tres grupos, ya normalizados. */
export async function loadCircle(): Promise<Circle> {
  const payload = await ask<RawCircle>("/api/friends");

  return {
    friends: toPilots(payload?.friends),
    incoming: toPilots(payload?.incoming),
    outgoing: toPilots(payload?.outgoing),
  };
}

/**
 * `GET /api/users?search=` — los pilotos que se pueden añadir.
 *
 * Nunca rechaza. Un fallo llega como `{ status: "failed" }` con el texto
 * que la ruta del navegador ya tradujo, porque quien decide cómo se
 * enseña un fallo es la pantalla y no quien lo pidió: este módulo
 * habla de «falló», no de «no hay nadie», y quien lo pinte decide si
 * eso es un aviso o una lista.
 */
export async function searchPilots(term: string): Promise<SearchResult> {
  try {
    const payload = await ask<{ available: boolean; users?: unknown }>(
      `/api/users?search=${encodeURIComponent(term)}`,
    );

    /* La ruta del navegador traduce el 404 del backend a `available:
       false`, así que esto no es un error: es la verdad de que el
       endpoint no existe. Cualquier otro fallo sí llega como excepción. */
    if (!payload?.available) return { status: "missing" };

    return { status: "ok", users: toPilots(payload.users) };
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error && error.message ? error.message : "Search failed",
    };
  }
}

/**
 * `POST /api/friends` — manda la solicitud, o acepta una cruzada.
 *
 * No devuelve a quién se le ha escrito: devuelve el piloto, que es lo
 * único que la pantalla necesita repintar, y pedirle además un
 * `status` obligaría a distinguir «creada» de «aceptada» en un sitio
 * donde las dos se pintan igual —una fila más en la lista de amigos—.
 */
export async function askToBeFriends(friendId: string): Promise<Pilot | null> {
  const payload = await ask<{ friend: unknown }>("/api/friends", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ friendId }),
  });

  return toPilots(payload?.friend)[0] ?? null;
}

/** `POST /api/friends/:userId/accept`. */
export async function acceptRequest(userId: string): Promise<Pilot | null> {
  const payload = await ask<{ friend: unknown }>(
    `/api/friends/${encodeURIComponent(userId)}/accept`,
    { method: "POST" },
  );

  return toPilots(payload?.friend)[0] ?? null;
}

/**
 * `DELETE /api/friends/:userId` — rechaza, cancela o deshace.
 *
 * Una función para las tres, porque en el backend es una sola y porque
 * para quien la llama es una sola cosa: esa fila deja de estar. El
 * backend la responde igual aunque no hubiera nada que borrar, así que
 * un doble clic no produce un error de mentira.
 */
export async function endFriendship(userId: string): Promise<void> {
  await ask<{ removed: true }>(`/api/friends/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}