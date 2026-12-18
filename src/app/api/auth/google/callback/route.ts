import { NextResponse, type NextRequest } from "next/server";
import { apiGoogleExchange } from "@/lib/api";
import {
  decodeGoogleState,
  GOOGLE_STATE_COOKIE,
  googlePublicOrigin,
  googleRedirectUri,
} from "@/lib/google-oauth";
import { createSession } from "@/lib/session";

/**
 * `GET /api/auth/google/callback?code&state` — vuelta desde Google.
 *
 * Google redirige aquí con un `code` de un solo uso. Se comprueba el
 * `state` contra la cookie que dejó `/api/auth/google/start` (sin
 * coincidencia no hay sesión: sería un callback fabricado), se canjea
 * el `code` en el backend —que pone el client secret y devuelve
 * `{ user, session }`— y se abre la misma cookie `ll.session` que el
 * login con contraseña. Los tokens de Supabase no pasan por el
 * navegador ni se guardan fuera de la cookie cifrada.
 *
 * Cualquier fallo (error del proveedor, state distinto, code caducado
 * o ya canjeado, backend caído) vuelve a `/signin?error=google` sin
 * sesión: el formulario lo pinta como «no se pudo entrar con Google».
 * El `code` no se reintenta nunca: es de un solo uso y Google lo
 * invalida al primer canje.
 */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  const clearState = (response: NextResponse): Response => {
    response.cookies.set(GOOGLE_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/api/auth/google",
      maxAge: 0,
    });
    return response;
  };

  // Ojo: nunca `request.url` como base — tras el proxy nginx es el
  // puerto interno (5500) y el navegador iría a un puerto cerrado.
  const base = googlePublicOrigin(request) || request.url;

  const fail = (): Response =>
    clearState(NextResponse.redirect(new URL("/signin?error=google", base)));

  const params = request.nextUrl.searchParams;
  const payload = decodeGoogleState(
    request.cookies.get(GOOGLE_STATE_COOKIE)?.value,
  );
  const code = params.get("code")?.trim() ?? "";
  const state = params.get("state") ?? "";

  if (
    params.get("error") ||
    !code ||
    !payload ||
    payload.state !== state
  ) {
    return fail();
  }

  try {
    const { user, accessToken, refreshToken, expiresAt } =
      await apiGoogleExchange({
        code,
        redirectUri: googleRedirectUri(request),
      });

    await createSession({ user, accessToken, refreshToken, expiresAt });
  } catch {
    return fail();
  }

  return clearState(NextResponse.redirect(new URL(payload.next, base)));
}
