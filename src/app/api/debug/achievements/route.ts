import { apiBase } from "@/lib/api-client";
import { readAccessToken } from "@/lib/session";

/**
 * TEMPORAL — diagnóstico de `GET /api/achievements`. BORRAR ESTA RUTA
 * en cuanto se sepa por qué «no responde».
 *
 * No cambia nada: hace la misma llamada que `src/lib/achievements.ts`
 * y devuelve status + cuerpo CRUDO tal cual los manda el backend, que
 * es justo lo que el aviso del perfil no puede enseñar (ahí solo cabe
 * un código). Solo se puede abrir con sesión, porque la cookie
 * `httpOnly` no la tiene el navegador: la lee el servidor de aquí.
 */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const accessToken = await readAccessToken();
  const url = `${apiBase()}/api/achievements`;

  if (!accessToken) {
    return Response.json(
      { where: url, session: false, note: "no hay token en la cookie" },
      { status: 200 },
    );
  }

  let status = 0;
  let body: unknown;

  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` },
    });

    status = response.status;
    body = await response.text().then((text) => {
      try {
        return JSON.parse(text);
      } catch {
        return text.slice(0, 2000);
      }
    });
  } catch (error) {
    return Response.json(
      { where: url, session: true, transport: String(error) },
      { status: 200 },
    );
  }

  return Response.json(
    { where: url, session: true, status, body },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
