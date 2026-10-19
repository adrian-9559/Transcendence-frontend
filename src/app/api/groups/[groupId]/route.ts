import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiDeleteGroup, isGroupId } from "@/lib/social";

/**
 * `DELETE /api/groups/:groupId` — borrar un grupo entero.
 *
 * El mismo reparto que el resto de rutas de grupos: el navegador no
 * puede llamar al backend porque el access token vive en una cookie
 * `httpOnly`, así que esta ruta abre la cookie, llama por él y devuelve
 * el resultado.
 *
 * Quién puede borrar lo decide el backend: solo el creador. Esta ruta no
 * sabe quién creó el grupo —eso no vive en el navegador—, así que no
 * adivina nada y se limita a traducir el fallo que llegue.
 *
 * La ruta del backend todavía no existe; mientras tanto, el 404 que
 * devuelva se enseña tal cual, porque un borrado que no ha ocurrido no
 * se puede presentar como si hubiera ocurrido. Está pedido en
 * `docs/BACKEND-PEDIDO.md`.
 */
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ groupId: string }> };

export async function DELETE(_request: Request, { params }: Context): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const { groupId } = await params;

  if (!isGroupId(groupId)) {
    return fail(400, "That group cannot be identified");
  }

  try {
    await apiDeleteGroup(accessToken, groupId);

    return ok({ deleted: true });
  } catch (error) {
    return failure(error);
  }
}

function failure(error: unknown): Response {
  switch (backendStatus(error)) {
    case 400:
      return fail(400, "That group cannot be identified");
    case 403:
      return fail(403, "Only the pilot who created the group can delete it");
    case 404:
      return fail(404, "That group does not exist or you are not in it");
    default:
      return fail(503, "Groups are unavailable right now");
  }
}
