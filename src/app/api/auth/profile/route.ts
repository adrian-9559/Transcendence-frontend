import { apiUpdateProfile } from "@/lib/api";
import { getSession } from "@/lib/dal";
import { readAccessToken, updateSessionUser } from "@/lib/session";

/**
 * `PATCH /api/auth/profile` — cambia el nombre visible de esta cuenta.
 *
 * El mismo puente que la ruta de ajustes y por el mismo motivo: el
 * access token vive solo en la cookie cifrada (`httpOnly`) y el
 * navegador no tiene con qué llamar al backend, así que esta ruta abre
 * la cookie, llama al backend con el token, deja al día la copia del
 * usuario que lleva la propia cookie y devuelve lo que el backend dice
 * que ha quedado.
 *
 * Solo el nombre. El correo y el identificador son la identidad de la
 * cuenta y no se cambian; el avatar y el tema ya tienen su propia ruta.
 */

/* Escribe cookies y habla con el backend: nada de esto se puede cachear. */
export const dynamic = "force-dynamic";

function refuse(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request): Promise<Response> {
  const accessToken = await readAccessToken();

  if (!accessToken) {
    return refuse(401, "Not signed in");
  }

  const body: unknown = await request.json().catch(() => ({}));

  /* Misma regla que el registro: recortado, de 1 a 50. Rechazar aquí
     lo inválido ahorra una ida y vuelta para que el backend diga lo
     mismo con un 400 genérico. */
  const name =
    typeof body === "object" && body !== null && typeof (body as { name?: unknown }).name === "string"
      ? (body as { name: string }).name.trim()
      : "";

  if (name.length === 0 || name.length > 50) {
    return refuse(400, "Name must be 1 to 50 characters");
  }

  const session = await getSession();

  try {
    const user = await apiUpdateProfile(accessToken, { name });

    /* La cookie guarda su propia copia del usuario y se acaba de
       quedar vieja: se actualiza con lo que el backend devolvió. */
    if (session) {
      await updateSessionUser(user);
    }

    return Response.json(user, { headers: { "Cache-Control": "no-store" } });
  } catch {
    /* Sin detalle, igual que en ajustes: un 404 aquí significa que el
       backend aún no expone el renombre, y eso lo tiene que ver quien
       escribe el backend, no quien está editando su ficha. */
    return refuse(503, "The name could not be saved");
  }
}
