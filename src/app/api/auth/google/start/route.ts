import { NextResponse } from "next/server";
import {
  buildGoogleAuthorizeUrl,
  encodeGoogleState,
  GOOGLE_STATE_COOKIE,
  googleClientId,
  googlePublicOrigin,
  googleRedirectUri,
  newGoogleState,
  safeInternalPath,
  STATE_TTL_SECONDS,
} from "@/lib/google-oauth";

/**
 * `GET /api/auth/google/start?next=<ruta>` — salida hacia Google.
 *
 * El botón «Entrar con Google» enlaza aquí: se guarda el `state`
 * (antifrude) junto al destino post-login en una cookie httpOnly de
 * 10 minutos y se redirige a la pantalla de consentimiento de Google,
 * que volverá a `/api/auth/google/callback` con un `code`.
 *
 * Sin client ID configurado no hay a dónde redirigir: de vuelta a
 * `/signin?error=google`, que el formulario pinta como fallo de
 * Google (mismo cajón que cualquier otro error del flujo).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const clientId = googleClientId();

  if (!clientId) {
    // Ojo: nunca `request.url` como base — tras el proxy nginx es el
    // puerto interno (5500) y el navegador iría a un puerto cerrado.
    const base = googlePublicOrigin(request) || request.url;
    return NextResponse.redirect(new URL("/signin?error=google", base));
  }

  const next = safeInternalPath(new URL(request.url).searchParams.get("next"));
  const state = newGoogleState();
  const redirectUri = googleRedirectUri(request);

  const response = NextResponse.redirect(
    buildGoogleAuthorizeUrl({ clientId, redirectUri, state }),
  );

  response.cookies.set(GOOGLE_STATE_COOKIE, encodeGoogleState({ state, next }), {
    httpOnly: true,
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: STATE_TTL_SECONDS,
    secure: redirectUri.startsWith("https://"),
  });

  return response;
}
