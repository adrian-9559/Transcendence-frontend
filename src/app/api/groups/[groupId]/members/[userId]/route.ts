import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiRemoveGroupMember, isGroupId, isUserId } from "@/lib/social";

/**
 * `DELETE /api/groups/:groupId/members/:userId` — sacar a un miembro,
 * o salir uno mismo.
 *
 * Una sola ruta para las dos cosas porque en el backend es una sola, y
 * porque para quien la llama es una sola cosa: quitar a alguien de un
 * grupo, que puede ser otra persona o oneself mismo. El backend responde
 * 200 aunque el piloto no estuviera dentro, así que un doble clic no
 * produce un error de mentira.
 *
 * Si el grupo se queda vacío, el backend lo borra solo. Aquí no hay que
 * hacer nada con eso: quien llama vuelve a pedir la lista y el grupo ya
 * no aparece.
 */
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ groupId: string; userId: string }> };

export async function DELETE(_request: Request, { params }: Context): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const { groupId, userId } = await params;

  if (!isGroupId(groupId)) {
    return fail(400, "That group cannot be identified");
  }

  if (!isUserId(userId)) {
    return fail(400, "That pilot cannot be identified");
  }

  try {
    await apiRemoveGroupMember(accessToken, groupId, userId);

    return ok({ removed: true });
  } catch (error) {
    return failure(error);
  }
}

function failure(error: unknown): Response {
  switch (backendStatus(error)) {
    case 400:
      return fail(400, "That group cannot be identified");
    case 404:
      return fail(404, "You are not in that group any more");
    default:
      return fail(503, "Groups are unavailable right now");
  }
}