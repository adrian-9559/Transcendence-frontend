import { apiDeleteAccount } from "@/lib/api";
import { readAccessToken } from "@/lib/session";

/**
 * `DELETE /api/auth/account` — borra la cuenta de quien llama.
 *
 * El tercer puente de la familia y con las mismas reglas: el navegador
 * no tiene el token (vive en la cookie `httpOnly`), así que esta ruta
 * lo abre, llama al backend y devuelve el resultado. La cookie la borra
 * quien llama —`signOutAction`—, porque borrar la cuenta y seguir con
 * su sesión puesta no puede pasar ni un instante.
 *
 * Nada de esto se puede cachear.
 */
export const dynamic = "force-dynamic";

function refuse(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(): Promise<Response> {
  const accessToken = await readAccessToken();

  if (!accessToken) {
    return refuse(401, "Not signed in");
  }

  try {
    await apiDeleteAccount(accessToken);

    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    /* Sin detalle, como en las rutas hermanas: un 404 aquí significa
       que el backend aún no expone el borrado, y eso lo tiene que ver
       quien escribe el backend, no quien está borrando su cuenta. */
    return refuse(503, "The account could not be deleted");
  }
}
