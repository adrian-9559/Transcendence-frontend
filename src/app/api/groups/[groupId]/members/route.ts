import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiAddGroupMember, isGroupId, isUserId } from "@/lib/social";

/**
 * `POST /api/groups/:groupId/members` — invitar a un piloto.
 *
 * Es idempotente y por eso devuelve 200 siempre, incluso si ya estaba:
 * invitar a alguien dos veces no es un error, es volver a invitar. Lo
 * que sí se distingue es el 404 del backend, que no dice si lo que no
 * se encuentra es el grupo o el piloto —a propósito, para no revelar
 * si un grupo existe— y que aquí se traduce a un texto que no escoge
 * entre las dos cosas por quien lo lee.
 */
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ groupId: string }> };

export async function POST(request: Request, { params }: Context): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const { groupId } = await params;

  if (!isGroupId(groupId)) {
    return fail(400, "That group cannot be identified");
  }

  const body: unknown = await request.json().catch(() => null);
  const userId =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).userId
      : null;

  if (!isUserId(userId)) {
    return fail(400, "That pilot cannot be identified");
  }

  try {
    const group = await apiAddGroupMember(accessToken, groupId, userId);

    if (!group) return fail(502, "The change could not be confirmed");

    return ok({ group });
  } catch (error) {
    return failure(error);
  }
}

function failure(error: unknown): Response {
  switch (backendStatus(error)) {
    case 400:
      return fail(400, "That pilot cannot be identified");
    case 404:
      return fail(404, "The group or that pilot could not be found");
    default:
      return fail(503, "Groups are unavailable right now");
  }
}