"use client";

import { ask } from "@/lib/bridge";
import { toGroup, toGroups, type Group } from "@/lib/social-wire";

/**
 * El cliente de los grupos, desde el navegador.
 *
 * Igual que `lib/friends.ts` y por el mismo motivo: el navegador nunca
 * habla con el backend, pide a las rutas de este sitio, que abren la
 * cookie cifrada, sacan el access token de ahí y llaman por él. El
 * token no sale nunca de la cookie.
 *
 * Lo que hay detrás es una idea sola y está en el backend: no hay
 * solicitudes ni aprobación. Un piloto entra en un grupo en el momento
 * en que alguien lo invita, y sale cuando sea él quien se quita —o
 * cuando quien lo puede hacer lo saca—. Aquí no hay ni un estado
 * intermedio que guardar, y por eso no hay ningún tipo que lo guarde:
 * lo que se pinta es la lista de grupos tal cual la devuelve
 * `GET /api/groups`.
 */

/**
 * `GET /api/groups` — los grupos, ya normalizados.
 *
 * Falla si la ruta no responde, y eso es distinto del caso de la
 * búsqueda de amigos —que traduce su 404 a «todavía no está
 * disponible»—: la ruta de grupos está en el backend y es una parte de
 * la pantalla, no un extra. Si no se puede leer, quien está en la
 * pantalla necesita enterarse.
 */
export async function loadGroups(): Promise<Group[]> {
  const payload = await ask<{ groups?: unknown }>("/api/groups");

  return toGroups(payload?.groups);
}

/**
 * `POST /api/groups` — `{ name, memberIds }`.
 *
 * El creador entra solo y el backend lo añade siempre, así que
 * `memberIds` son los demás. Que sean al menos uno no lo decide esta
 * función: lo decide la ruta, que es donde se puede decir «invita a
 * alguien» sin traducir un error. Aquí solo se pasa lo que hay.
 */
export async function createGroup(name: string, memberIds: string[]): Promise<Group | null> {
  const payload = await ask<{ group: unknown }>("/api/groups", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, memberIds }),
  });

  return toGroup(payload?.group);
}

/**
 * `POST /api/groups/:groupId/members` con `{ userId }`.
 *
 * Idempotente: invitar a alguien que ya está dentro responde 200 y no
 * es un error. Por eso no se traduce el 409 —que aquí no existe— ni se
 * avisa de nada: quien pinte repinta la lista y ve que el piloto ya
 * estaba.
 */
export async function addGroupMember(groupId: string, userId: string): Promise<Group | null> {
  const payload = await ask<{ group: unknown }>(
    `/api/groups/${encodeURIComponent(groupId)}/members`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    },
  );

  return toGroup(payload?.group);
}

/**
 * `DELETE /api/groups/:groupId/members/:userId` — sacar a alguien, o
 * salir uno mismo.
 *
 * Una sola función para las dos cosas porque en el backend es una sola
 * ruta y porque para quien la llama es una sola cosa: quitar a alguien
 * de un grupo. Salir es darle el UUID propio, y el backend responde
 * 200 igual aunque no estuviera dentro, así que un doble clic no
 * produce un error de mentira.
 */
export async function removeGroupMember(groupId: string, userId: string): Promise<void> {
  await ask<{ removed: true }>(
    `/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
    { method: "DELETE" },
  );
}

/**
 * `DELETE /api/groups/:groupId` — borrar el grupo entero.
 *
 * Solo el creador puede hacerlo, y lo decide el backend: esta función no
 * puede saber si el que llama es el admin, porque eso no vive en el
 * navegador. De ahí que el botón solo salga cuando `adminId` apunta a
 * uno mismo —el único sitio donde se puede mirar— y que un fallo aquí se
 * enseñe tal cual lo escriba la ruta.
 *
 * La ruta ya existe en el backend y responde `{ deleted: true }`. El
 * único caso que no es un 200 es el de quien no es el admin —403— o el
 * de quien ya no está en el grupo —404—, y los dos se enseñan tal cual:
 * un borrado que no ha pasado no se puede presentar como si hubiera
 * pasado.
 */
export async function deleteGroup(groupId: string): Promise<void> {
  await ask<{ deleted: true }>(`/api/groups/${encodeURIComponent(groupId)}`, {
    method: "DELETE",
  });
}