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
 * El resultado de una búsqueda.
 *
 * `available: false` no es una lista vacía: es «el backend todavía no
 * tiene ruta de búsqueda». La diferencia importa porque una lista
 * vacía afirma que no hay nadie con ese nombre —una afirmación sobre
 * el mundo— y aquí lo que no hay es la búsqueda.
 */
export type SearchResult =
  | { available: true; users: Pilot[] }
  | { available: false };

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

/** `GET /api/users?search=` — los pilotos que se pueden añadir. */
export async function searchPilots(term: string): Promise<SearchResult> {
  const payload = await ask<{ available: boolean; users?: unknown }>(
    `/api/users?search=${encodeURIComponent(term)}`,
  );

  if (!payload?.available) return { available: false };

  return { available: true, users: toPilots(payload.users) };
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