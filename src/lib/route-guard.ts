import { fail } from "@/lib/bridge";
import { readAccessToken } from "@/lib/session";

/**
 * El acceso de las rutas que hablan con el backend en nombre del piloto.
 *
 * Todas pasan por aquí en vez de llevar su propio `if`, por el mismo
 * motivo que las páginas privadas pasan por `requireUser`: que la
 * respuesta no dependa de que alguien se acuerde de comprobarlo.
 *
 * Y la comprobación es de cookie, no de página. `/chat` y `/friends`
 * ya están cerradas en el proxy y en su página con `requireUser`; esto
 * es la tercera capa y la que de verdad protege el dato, porque estas
 * rutas devuelven los mensajes y las amistades de quien las llama, y
 * una petición directa no pasa por el proxy.
 */

/** El access token de la sesión abierta, o `null`. */
export async function tokenOrNull(): Promise<string | null> {
  return readAccessToken();
}

/**
 * Un 401 con el mismo texto en todas partes, para no filtrar por qué.
 *
 * Sin distinguir «no hay cookie» de «la cookie caducó»: para quien
 * pregunta es lo mismo —no hay sesión— y distinguirlas solo daría una
 * pista sobre cómo funciona la cookie a quien no la tiene.
 */
export function refuse(): Response {
  return fail(401, "Not signed in");
}