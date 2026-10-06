import { verifySession } from "@/lib/dal";

/**
 * `GET /api/auth/session` — quién está volando, para el navegador.
 *
 * El navegador no puede abrir la cookie de sesión: es `httpOnly`, y esa
 * es justo la razón por la que existe. Así que el estado que la interfaz
 * necesita no se puede resolver en el cliente y tiene que pasar por
 * aquí. Se devuelve el usuario y nada más —ni tokens, ni la sesión
 * entera—, porque la respuesta de esta ruta es pública por definición.
 *
 * Un 200 con `user: null` es la respuesta normal de quien no ha
 * iniciado sesión, no un 401: "no hay sesión" es un estado de la
 * interfaz, no un error, y obligar al cliente a distinguir entre 200 y
 * 401 solo añadiría una forma de equivocarse.
 */

/* Lee una cookie, así que la ruta es dinámica por naturaleza. Se dice
   igual para que nadie lo lea como una ruta cacheable por descuido: una
   respuesta de sesión cacheada es un token viejo servido como fresco. */
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await verifySession();

  return Response.json(
    { user },
    { headers: { "Cache-Control": "no-store" } },
  );
}