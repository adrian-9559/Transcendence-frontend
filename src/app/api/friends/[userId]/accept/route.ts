import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiAcceptFriend, isUserId } from "@/lib/social";

/**
 * `POST /api/friends/:userId/accept` — acepta la solicitud entrante.
 *
 * El backend responde 404 en todo lo que no sea exactamente eso: sin
 * fila, ya aceptada, o una solicitud que salió de aquí. Se traduce a
 * un 404 con un texto que no explica cuál de las tres fue, porque esa
 * diferencia no le sirve a quien está en la pantalla y sí le serviría a
 * quien está mirando el tráfico.
 */
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ userId: string }> };

export async function POST(_request: Request, { params }: Context): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const { userId } = await params;

  if (!isUserId(userId)) {
    return fail(400, "That pilot cannot be identified");
  }

  try {
    const friend = await apiAcceptFriend(accessToken, userId);

    if (!friend) return fail(502, "The request could not be confirmed");

    return ok({ friend });
  } catch (error) {
    if (backendStatus(error) === 404) {
      return fail(404, "There is no pending request from that pilot");
    }

    if (backendStatus(error) === 400) {
      return fail(400, "That pilot cannot be identified");
    }

    return fail(503, "The request could not be accepted right now");
  }
}