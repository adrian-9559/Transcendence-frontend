import { fail, ok } from "@/lib/bridge";
import { tokenOrNull } from "@/lib/route-guard";
import { publicApiBase } from "@/lib/api-client";

/**
 * `GET /api/race/token` — el access token para el WebSocket de la
 * carrera, y la URL a la que conectarse.
 *
 * Es el puente que ya abre `/api/chat/token` para el chat, y existe
 * por el mismo motivo: la cookie de sesión es `httpOnly` y vive en el
 * dominio de la web, así que en producción (Vercel → Render) una
 * petición directa al backend no la lleva —`SameSite=Lax` no manda
 * cookies en fetch cross-site— y el token sale siempre401. Pidiéndolo
 * aquí, en el mismo origen, la cookie viaja y quien habla con el
 * backend es el servidor.
 *
 * Lo que sale es un access token de Supabase —vida corta, una hora,
 * inservible sin el `refreshToken`, que sigue dentro de la cookie
 * cifrada y nunca sale— a cambio de que el navegador pueda mandarlo
 * en el primer frame del protocolo (un WebSocket no lleva cabeceras).
 * La URL del socket se deriva en el servidor desde `NEXT_PUBLIC_API_URL`
 * (`http`→`ws`), igual que `chatSocketUrl`.
 *
 * Con sesión sale `{ token, url }`; sin ella, `{ guest: true, url }`
 * y el cliente juega con una identidad invitada efímera (un id por
 * pestaña y un nombre visible) que el gateway acepta tal cual: la
 * carrera no persiste nada, así que dos personas sin registrarse
 * pueden emparejarse en aleatorio igual que dos cuentas.
 *
 * Sin configuración (`NEXT_PUBLIC_API_URL`) →500 sin detalle, que la
 * consola del servidor diga qué variable falta.
 */
export const dynamic = "force-dynamic";

/** `ws://` / `wss://` del backend para `/api/race` (URL pública: la abre el navegador). */
function raceSocketUrl(): string {
  return `${publicApiBase().replace(
    /^http/i,
    (scheme) => (scheme === "https" ? "wss" : "ws"),
  )}/api/race`;
}

export async function GET(): Promise<Response> {
  const accessToken = await tokenOrNull();

  try {
    const url = raceSocketUrl();

    if (!accessToken) return ok({ guest: true, url });

    return ok({ token: accessToken, url });
  } catch {
    /* falla cuando `NEXT_PUBLIC_API_URL` no está puesta:
       es un problema de despliegue, no de quien está en la pantalla. */
    return fail(500, "The race is not configured");
  }
}
