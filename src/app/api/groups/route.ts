import { backendStatus, fail, ok } from "@/lib/bridge";
import { refuse, tokenOrNull } from "@/lib/route-guard";
import { apiCreateGroup, apiListGroups, isUserId } from "@/lib/social";

/**
 * `GET /api/groups` y `POST /api/groups` — el puente del navegador al
 * backend de grupos.
 *
 * El mismo reparto que en `/api/friends`: el navegador no puede llamar
 * al backend porque el access token vive en una cookie `httpOnly`, así
 * que estas rutas abren la cookie, llaman por él y devuelven las filas
 * TAL Y COMO LLEGAN. Quien normaliza es el navegador, con `toGroups`.
 *
 * El nombre se recorta y se comprueba aquí para no gastar una ida y
 * vuelta en algo que el backend va a rechazar igual. Los límites son
 * los suyos —`createGroupSchema`— escritos otra vez porque no hay un
 * contrato compartido entre repos: es el mismo precio que paga
 * `/api/friends` con sus statuses, y la razón por la que
 * `docs/BACKEND-PEDIDO.md` insiste en que el contrato esté escrito.
 */
export const dynamic = "force-dynamic";

/** `name` de `createGroupSchema`: recortado, de 1 a 50 caracteres. */
const MAX_NAME = 50;

/** `memberIds` de `createGroupSchema`: de 1 a 50 UUID. */
const MAX_MEMBERS = 50;

/** `GET` — los grupos donde participa el piloto, con sus miembros. */
export async function GET(): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  try {
    return ok({ groups: await apiListGroups(accessToken) });
  } catch (error) {
    return failure(error);
  }
}

/** `POST` con `{ name, memberIds }`. 201 al crearlo. */
export async function POST(request: Request): Promise<Response> {
  const accessToken = await tokenOrNull();

  if (!accessToken) return refuse();

  const body: unknown = await request.json().catch(() => null);
  const input =
    typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;

  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const memberIds = Array.isArray(input?.memberIds) ? input.memberIds : [];

  if (name.length === 0) {
    return fail(400, "Give the group a name");
  }

  if (name.length > MAX_NAME) {
    return fail(400, `The name can be at most ${MAX_NAME} characters`);
  }

  /* Un grupo sin nadie es un grupo que no se puede escribir: el backend
     lo rechaza, y el aviso de aquí puede decir exactamente por qué en
     vez de dejar que llegue un 400 con un texto pensado para código. */
  if (memberIds.length === 0) {
    return fail(400, "Invite at least one pilot");
  }

  if (memberIds.length > MAX_MEMBERS) {
    return fail(400, `A group holds at most ${MAX_MEMBERS} pilots`);
  }

  if (!memberIds.every(isUserId)) {
    return fail(400, "That pilot cannot be identified");
  }

  try {
    const group = await apiCreateGroup(accessToken, name, memberIds);

    if (!group) return fail(502, "The group could not be confirmed");

    return ok({ group }, 201);
  } catch (error) {
    return failure(error);
  }
}

/**
 * Traduce un fallo del backend a una respuesta con su status.
 *
 * El 404 tiene un matiz que no se puede esconder: el backend responde
 * lo mismo cuando el invitado no existe y cuando no lo encuentra por
 * otra razón, así que el texto dice «alguien de esa lista no existe» y
 * no «este invited no existe». Con otro nombre se le dice a quien está
 * en la pantalla que el problema está en lo que eligió, que es donde
 * puede mirar.
 */
function failure(error: unknown): Response {
  switch (backendStatus(error)) {
    case 400:
      return fail(400, "That group cannot be created with those details");
    case 404:
      return fail(404, "One of those pilots does not exist");
    default:
      return fail(503, "Groups are unavailable right now");
  }
}