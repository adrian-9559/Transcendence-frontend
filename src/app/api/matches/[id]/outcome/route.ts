import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiSetMatchOutcome, isMatchId, isMatchOutcome } from "@/lib/matches";

/**
 * `PATCH /api/matches/:id/outcome` — apunta cómo acabó una partida
 * (`landed`, `hard` o `crash`).
 *
 * El juego no lo manda al guardar la partida: la web lo sabe al acabar
 * (evento `moonlander:match-result`) y lo apunta aquí con el id que le
 * llega en `moonlander:match-saved`. Ver `unity-game.tsx`.
 */
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  const outcome =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).outcome
      : undefined;

  if (!isMatchId(id) || !isMatchOutcome(outcome)) {
    return fail(400, "That match result cannot be recorded");
  }

  try {
    await apiSetMatchOutcome(accessToken, id, outcome);
    return ok({ match: { id, outcome } });
  } catch (error) {
    switch (backendStatus(error)) {
      case 401:
        return refuse();
      case 404:
        return fail(404, "That match does not exist");
      case 409:
        return fail(409, "That match already has a result");
      default:
        return fail(503, "Match recording is unavailable right now");
    }
  }
}
