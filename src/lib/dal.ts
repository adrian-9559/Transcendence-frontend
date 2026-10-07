import { cache } from "react";
import { redirect } from "next/navigation";
import { apiMe, ApiError } from "@/lib/api";
import { readAccessToken, readSession } from "@/lib/session";
import type { SessionUser } from "@/lib/session-keys";

/**
 * El sitio donde se decide si hay piloto.
 *
 * Todas las páginas privadas pasan por aquí en vez de llevar su propio
 * `if`, para que la respuesta no dependa de que alguien recuerde
 * comprobarla. El proxy aparta a quien no tiene sesión, pero eso es una
 * comprobación optimista que solo ordena tráfico: no protege datos.
 * La comprobación de verdad, contra la fuente, tiene que ocurrir aquí,
 * junto al punto donde se leen los datos.
 *
 * Todo va en `cache()` de React porque estas funciones se llaman varias
 * veces dentro de un mismo render —la página, un componente hoja, otro
 * layout— y sin memoizar cada llamada volvería al backend otra vez. El
 * alcance de `cache` es el render, nunca la petición: nada de esto
 * sobrevive de un usuario al siguiente.
 */

/**
 * Lo que hay en la cookie, sin salir a la red. `null` si no hay sesión o
 * si ya caducó.
 *
 * Es la lectura barata, y sirve para pintar. No para decidir: un token
 * revocado en el servidor de Auth sigue descifrando perfectamente.
 */
export const getSession = cache(async () => {
  return readSession();
});

/**
 * El piloto de la ruta, o `null`. La confirmación real va contra
 * `/api/auth/me`, que a su vez pregunta a Supabase, porque un JWT bien
 * firmado puede haber sido revocado en el servidor y es el único que
 * sabe cuál sigue vivo.
 */
export const verifySession = cache(async (): Promise<SessionUser | null> => {
  const session = await getSession();
  if (!session) return null;

  const accessToken = await readAccessToken();
  if (!accessToken) return null;

  try {
    return await apiMe(accessToken);
  } catch (error) {
    // Un 401 o un 403 es la respuesta honesta: ese token ya no vale.
    // Cualquier otra cosa —el backend caído, un 500, la red— no prueba
    // que la sesión sea inválida, y tirar la sesión de alguien porque
    // el servidor tuvo un mal día sería peor que mostrar su perfil
    // pedido a la API, que es lo mismo que hace este sitio cuando la
    // API no responde.
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      return null;
    }

    return session.user;
  }
});

/**
 * La puerta de las páginas privadas: el piloto, o una redirección.
 *
 * Se llama al principio de la página y no en un layout. Un layout no se
 * vuelve a renderizar al navegar, así que una comprobación puesta ahí
 * se quedaría sin aplicar en cuanto el usuario cambiaría de sección con
 * el dock, que es justo el caso que un guard tiene que cubrir.
 */
export const requireUser = cache(async (): Promise<SessionUser> => {
  const user = await verifySession();

  if (!user) {
    redirect("/signin");
  }

  return user;
});