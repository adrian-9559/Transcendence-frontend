import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiRemoveFriend, isUserId } from "@/lib/social";

/**
 * `DELETE /api/friends/:userId` — rechaza, cancela o deshace.
 *
 * Una sola ruta para las tres cosas porque el backend tiene una sola
 * para las tres: `DELETE` borra la fila que haya entre los dos, esté
 * pendiente o aceptada. Es idempotente —sin fila también se contesta
 * éxito—, así que el botón de «quitar amigo» puede pulsarse dos veces
 * sin que la segunda parezca un fallo.
 */
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ userId: string }> };

export async function DELETE(_request: Request, { params }: Context): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const { userId } = await params;

  if (!isUserId(userId)) {
    return fail(400, "That pilot cannot be identified");
  }

  try {
    await apiRemoveFriend(accessToken, userId);

    return ok({ removed: true });
  } catch (error) {
    /* El backend no devuelve 404 aquí —la fila puede no existir— y por
       eso casi todo lo que puede salir es «no hay sesión» o «el servicio
       no responde». Un 400 sí es posible, y es el mismo de siempre. */
    if (backendStatus(error) === 400) {
      return fail(400, "That pilot cannot be identified");
    }

    return fail(503, "The friendship could not be removed right now");
  }
}