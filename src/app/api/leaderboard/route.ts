import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiLeaderboard } from "@/lib/leaderboard";

/**
 * `GET /api/leaderboard` — el puente del navegador al ranking.
 *
 * El navegador no puede llamar al backend: el access token vive en una
 * cookie `httpOnly` y `leaderboard.ts` es un módulo de servidor por
 * diseño. Esta ruta es el puente, y la query viaja tal cual —sin
 * reescribirla— porque quien valida los filtros es el backend: él
 * distingue un parámetro desconocido (se ignora) de un valor inválido
 * dentro de un filtro (400), y repetir esas reglas aquí sería un
 * segundo sitio donde pudieran desviarse.
 *
 * El 401 del backend (token caducado) se traduce al mismo 401 que da
 * esta ruta sin cookie: para quien está en la pantalla es lo mismo —no
 * hay sesión— y la pantalla reacciona igual en los dos casos.
 *
 * Sin cookie (invitado) también se pide: el backend sirve el ranking
 * público sin `me`. Solo `scope=friends` se corta aquí con 401, porque
 * sin sesión no hay amigos.
 */
export const dynamic = "force-dynamic";

/** `GET` — el ranking con los filtros de la query. */
export async function GET(request: Request): Promise<Response> {
  const accessToken = await tokenOrNull();
  const url = new URL(request.url);

  if (!accessToken && url.searchParams.get("scope") === "friends") {
    return refuse();
  }

  try {
    return ok(await apiLeaderboard(accessToken, url.search));
  } catch (error) {
    return failure(error);
  }
}

/**
 * Traduce un fallo del backend a una respuesta con su status.
 *
 * El status se conserva porque hay Distinto entre «los filtros no se
 * pueden mezclar» (400), «la sesión ya no vale» (401) y «el backend no
 * responde» (503), y la pantalla reacciona distinto a cada uno. El
 * mensaje se sustituye: el del backend está escrito para quien lee
 * código, no para quien está mirando una tabla.
 */
function failure(error: unknown): Response {
  switch (backendStatus(error)) {
    case 400:
      return fail(400, "Those filters do not go together");
    case 401:
      return refuse();
    default:
      return fail(503, "The ranking is unavailable right now");
  }
}
