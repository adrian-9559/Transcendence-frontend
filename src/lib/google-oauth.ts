import { randomBytes } from "node:crypto";

/**
 * Login con Google en modo redirect (sin popup).
 *
 * Este módulo es de servidor: lo importan las rutas
 * `/api/auth/google/start` y `/api/auth/google/callback`. El botón del
 * navegador solo enlaza a `start`; el `code` que Google devuelve al
 * callback se canjea en el backend (`POST /api/auth/google/exchange`,
 * con el client secret, que nunca llega al navegador) y la cookie de
 * sesión `ll.session` se abre aquí, en el servidor, igual que con el
 * login por contraseña. Nada de GIS ni de `window.google`: el popup
 * que GIS abría lo bloquean los navegadores (Safari, Brave Shields,
 * extensiones) y el login moría en silencio.
 *
 * El `redirect_uri` tiene que ser EXACTAMENTE el mismo en la
 * autorización y en el canje (Google lo exige), así que se deriva en
 * los dos sitios desde la misma configuración: primero
 * `NEXT_PUBLIC_SITE_URL`/`FRONTEND_URL` (el origen público), y como
 * respaldo la cabecera Host de la petición. Y tiene que estar
 * registrado tal cual en Google Cloud Console (Credentials →
 * Authorized redirect URIs).
 */

export const GOOGLE_CALLBACK_PATH = "/api/auth/google/callback";
export const GOOGLE_STATE_COOKIE = "ll.googleState";

const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const STATE_TTL_SECONDS = 600;

/** Solo se admite una ruta interna; lo demás vuelve al perfil. */
export function safeInternalPath(value: string | null | undefined): string {
  const path = (value ?? "").trim();

  return path.startsWith("/") && !path.startsWith("//") ? path : "/profile";
}

/** Client ID público de Google (el mismo en servidor y en el bundle). */
export function googleClientId(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
}

export function googlePublicOrigin(request: Request): string {
  const configured = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.FRONTEND_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Configuración ilegible: se cae a la cabecera Host de abajo.
    }
  }

  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const proto = (request.headers.get("x-forwarded-proto") || "https")
    .split(",")[0]
    .trim();

  return host ? `${proto}://${host}` : "";
}

/** El `redirect_uri` exacto: origen público + ruta de callback. */
export function googleRedirectUri(request: Request): string {
  return `${googlePublicOrigin(request)}${GOOGLE_CALLBACK_PATH}`;
}

/** Estado antifrude: 32 bytes aleatorios en hex, de un solo uso. */
export function newGoogleState(): string {
  return randomBytes(32).toString("hex");
}

/** URL de consentimiento de Google para el flujo de autorización. */
export function buildGoogleAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(GOOGLE_AUTHORIZE_URL);

  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", input.state);
  url.searchParams.set("prompt", "select_account");

  return url.toString();
}

export interface GoogleStatePayload {
  state: string;
  next: string;
}

/** `{ state, next }` en base64url: caracteres seguros para una cookie. */
export function encodeGoogleState(payload: GoogleStatePayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/** Deshace `encodeGoogleState`; cualquier cosa rara es `null`. */
export function decodeGoogleState(
  raw: string | undefined | null,
): GoogleStatePayload | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as Record<string, unknown>;

    if (typeof parsed.state !== "string" || !parsed.state) return null;

    return {
      state: parsed.state,
      next: safeInternalPath(
        typeof parsed.next === "string" ? parsed.next : null,
      ),
    };
  } catch {
    return null;
  }
}

export { STATE_TTL_SECONDS };
