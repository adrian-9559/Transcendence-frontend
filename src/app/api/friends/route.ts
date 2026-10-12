import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiAddFriend, apiListFriends, isUserId } from "@/lib/social";

/**
 * `GET /api/friends` y `POST /api/friends` — el puente del navegador al
 * backend de amistades.
 *
 * El navegador no puede llamar al backend: el access token vive en una
 * cookie `httpOnly` y `social.ts` es un módulo de servidor por diseño.
 * Esta ruta es el puente, y devuelve las filas TAL Y COMO LLEGAN —sin
 * normalizar— porque el navegador las normaliza con `toPilots`, que es
 * el mismo que decide si un `theme` es uno de los siete acentos del
 * proyecto o un color que no existe.
 *
 * El `friendId` se comprueba antes de gastar nada: el backend lo haría
 * igual y con un 400, pero este es el sitio donde se puede decir «no se
 * sabe a quién se le pide amistad» en vez de filtrar el nombre de un
 * campo del backend que no está pensado para enseñarse.
 */
export const dynamic = "force-dynamic";

/** `GET` — amigos aceptados, solicitudes entrantes y salientes. */
export async function GET(): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  try {
    return ok(await apiListFriends(accessToken));
  } catch (error) {
    return failure(error);
  }
}

/** `POST` con `{ friendId }`. 201 al crearla, 200 si acepta una cruzada. */
export async function POST(request: Request): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const body: unknown = await request.json().catch(() => null);
  const friendId =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).friendId
      : null;

  if (!isUserId(friendId)) {
    return fail(400, "That pilot cannot be identified");
  }

  try {
    const friend = await apiAddFriend(accessToken, friendId);

    if (!friend) return fail(502, "The friend request could not be confirmed");

    return ok({ friend }, 201);
  } catch (error) {
    return failure(error);
  }
}

/**
 * Traduce un fallo del backend a una respuesta con su status.
 *
 * El status se conserva porque hay Distinto entre «no hay amistad con
 * esa persona» (404), «ya sois amigos» (409) y «el backend no
 * responde» (503), y la pantalla reacciona distinto a cada uno. El
 * mensaje se sustituye: el del backend está escrito para quien lee
 * código, no para quien está añadiendo a un amigo.
 */
function failure(error: unknown): Response {
  switch (backendStatus(error)) {
    case 400:
      return fail(400, "That pilot cannot be identified");
    case 404:
      return fail(404, "That pilot does not exist");
    case 409:
      return fail(409, "You already sent a request to that pilot");
    default:
      return fail(503, "Friendship is unavailable right now");
  }
}