import { fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiSearchUsers } from "@/lib/social";

/**
 * `GET /api/users?search=` — buscar pilotos a los que poder mandarle
 * una solicitud de amistad.
 *
 * ── ESTE ENDPOINT TODAVÍA NO ESTÁ EN EL BACKEND ────────────────
 * El backend no tiene ninguna ruta de búsqueda de usuarios: solo sabe
 * decir con quién tienes relación (`GET /api/friends`). El contrato
 * que este puente pide está escrito en `docs/BACKEND-PEDIDO.md`, y es
 * un 404 honesto —y no un error— mientras no exista.
 *
 * Y un 404 se traduce a `available: false`, NO a una lista vacía: una
 * lista vacía dice «no hay nadie con ese nombre», que es una
 * afirmación sobre el mundo y nada detrás la sostiene. `available:
 * false` dice «esto todavía no funciona», que es la verdad.
 *
 * El mínimo de caracteres no lo pone este archivo por capricho, sino
 * por lo que costaría al backend: menos de dos letras son casi todos
 * los usuarios del sistema y no es una búsqueda, es un volcado. Con
 * eso, el 400 es rápido —no sale a la red— y el aviso que ve quien
 * escribe dice algo accionable.
 */
export const dynamic = "force-dynamic";

/** Por debajo de esto no hay búsqueda, hay un listado de la tabla. */
const MIN_CHARS = 2;

/** Tope de la URL del backend, que ya está acotado por su lado. */
const MAX_CHARS = 40;

export async function GET(request: Request): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const term = new URL(request.url).searchParams.get("search")?.trim() ?? "";

  if (term.length < MIN_CHARS) {
    return fail(400, `Type at least ${MIN_CHARS} characters`);
  }

  try {
    const users = await apiSearchUsers(accessToken, term.slice(0, MAX_CHARS));

    if (users === null) {
      return ok({ available: false, users: [] as never[] });
    }

    return ok({ available: true, users });
  } catch {
    /* Aquí no se distingue el 404 del 503: `apiSearchUsers` ya ha
       traducido el 404 a `null`, y lo que llega aquí con un error es de
       verdad —red caída, backend parado—, que es otra cosa y se enseña
       como otra cosa. */
    return fail(503, "Search is unavailable right now");
  }
}