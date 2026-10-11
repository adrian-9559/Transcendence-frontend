import { fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { chatSocketUrl } from "@/lib/social";

/**
 * `GET /api/chat/token` — el access token para el WebSocket, y la URL
 * a la que conectarse.
 *
 * ── ESTA RUTA ROMPE UNA COSA A PROPÓSITO ────────────────────────
 * La cookie de sesión es `httpOnly` y va cifrada, y ese es el motivo de
 * que exista: un XSS en el navegador no puede leerla. El chat en
 * tiempo real necesita el token en el navegador, porque el primer
 * frame del protocolo es `{ type: "auth", token }` y un WebSocket no
 * puede llevar cabeceras. Las dos cosas no caben a la vez, y la
 * diferencia real es que, sin esto, no hay chat en tiempo real.
 *
 * Se ha medido lo que cuesta. Lo que sale de aquí es un access token
 * de Supabase —vida corta, una hora, y además useless sin el
 * `refreshToken`, que sigue dentro de la cookie cifrada y nunca sale—,
 * a cambio de que ese token sí sea legible por un script de la página
 * durante el tiempo que dure la sesión. El `refreshToken` es la
 * sesión entera; este no. Por eso la sesión sigue siendo `httpOnly`
 * y esto es un puente, no una vuelta atrás.
 *
 * Lo que NO se hace, y es lo que de verdad lo haría aceptable en un
 * sistema que importara:
 *
 *   · Poner el token en la URL —`?token=…`— acabaría en los logs de
 *     acceso. Por eso el protocolo lo manda en un frame.
 *   · Cachear la respuesta. Va con `no-store` por `ok`, y además no
 *     hay ninguna cabecera que la convierta en cacheable.
 *   · Dejarla sin sesión. Abajo se comprueba: sin cookie no hay token,
 *     y sin token no hay nada que devolver.
 *
 * Si algún día el backend emite un token propio para el chat —
 * uno de vida corta, ligado solo al socket y que no sirva para nada
 * más— esto desaparece entero y el puente se borra. Está en la lista
 * de lo que hay que pedirle.
 */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  let url: string;

  try {
    url = chatSocketUrl();
  } catch {
    /* `chatSocketUrl` falla cuando `NEXT_PUBLIC_API_URL` no está puesta,
       que es un problema de despliegue y no de quien está en la
       pantalla: se responde 500 sin detalle para que la consola del
       servidor sea la que diga qué variable falta. */
    return fail(500, "The chat is not configured");
  }

  return ok({ token: accessToken, url });
}