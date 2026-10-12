/**
 * Cliente de la API de Transcendence, desde el servidor.
 *
 * Solo se usa en el servidor, y por diseño: la contraseña y el
 * `refreshToken` viajan en peticiones que nacen aquí y nowhere más, que
 * es justo lo que dice el `.env.example` al no prefijar `NEXT_PUBLIC_API_URL` con
 * `NEXT_PUBLIC_`. Nada de este módulo debe acabar en un bundle de
 * navegador; sus importadores (`actions/auth.ts`, `dal.ts`) son todos
 * de servidor.
 *
 * El backend responde siempre con el mismo sobre —`{ success, data,
 * error }`— así que este módulo es el único sitio donde hay que
 * desenvolverlo. Abajo del todo se deshace una vez y nunca más.
 *
 * Cuatro rutas: `login`, `register`, `me` y `settings`. Las dos
 * primeras comparten `toAuthResult` porque el backend devuelve la
 * misma forma de sesión en ambas, y separarlas sería copiar la
 * normalización de la caducidad —
 * justo el detalle que, copiado dos veces, acaba divergiendo.

/* El tipo del usuario y su normalizador viven en `session-keys` y no
   aquí: los comparten la cookie, el DAL y este cliente, y declararlos
   tres veces es exactamente como un campo nuevo llega a dos de los tres
   y el perfil muestra un hueco. Los ajustes son dos de sus campos, así
   que tampoco necesitan el suyo. */
import { toSessionUser, type SessionUser } from "@/lib/session-keys";

/* Los valores válidos de los ajustes son las listas del proyecto, no las
   del backend: el backend valida con las suyas, que están escritas a mano
   y se desincronizan solas. Aquí se normaliza con las nuestras para que
   un valor desconocido no llegue nunca a pintar. */
import { readPilotAvatar, type PilotAvatar } from "@/data/eye";
import { isThemeId, type ThemeId } from "@/data/themes";

/** Un fallo de la API con su status y su código estable. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Falla pronto y en claro si `NEXT_PUBLIC_API_URL` no está puesta. Sin esto el
 * primer login fallaría con un `fetch` de `undefined/undefined`, que no
 * dice ni qué variable falta ni dónde mirar.
 */
function apiUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim();

  if (!url) {
    throw new ApiError(
      500,
      "NEXT_PUBLIC_API_URL_MISSING",
      "NEXT_PUBLIC_API_URL is not set — the frontend cannot reach the backend",
    );
  }

  return url.replace(/\/+$/, "");
}

type Envelope<T> =
  | { success: true; data: T; error: null }
  | {
      success: false;
      data: null;
      error: { code: string; message: string; details?: unknown };
    };

function isEnvelope(value: unknown): value is Envelope<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    "error" in value
  );
}

/**
 * Una llamada a la API. Desenvuelve el sobre y convierte cualquier
 * fallo en `ApiError`, de modo que quien llama solo tiene que mirar el
 * status y nunca soupar JSON ni peticiones que se quedaron colgadas.
 *
 * `cache: "no-store"` no es opcional aquí: una respuesta de login o de
 * `/me` cacheada por el fetch de Next significaría un token viejo
 * servido como fresco, que es la clase de fallo que en autenticación no
 * se perdona.
 */
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${apiUrl()}${path}`, {
      ...init,
      cache: "no-store",
      headers: { Accept: "application/json", ...init.headers },
    });
  } catch {
    // `fetch` solo lanza si no hubo respuesta: DNS, conexión rechazada,
    // el backend apagado. No hay status que enseñar, así que se reporta
    // como servicio no disponible.
    throw new ApiError(503, "API_UNREACHABLE", "The authentication service is unavailable");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(
      502,
      "API_BAD_RESPONSE",
      "The authentication service returned an unreadable response",
    );
  }

  if (!isEnvelope(body)) {
    throw new ApiError(502, "API_BAD_SHAPE", "Unexpected response shape from the API");
  }

  if (!response.ok || !body.success) {
    const code = body.error?.code ?? "UNKNOWN";
    const message = body.error?.message ?? "The authentication service is unavailable";
    throw new ApiError(response.status || 502, code, message);
  }

  return body.data as T;
}

/** Un string no vacío, o `null`. */
function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * El usuario público del backend, o un 502 si lo que llegó no lo es.
 *
 * Lo normaliza `toSessionUser`, que es el mismo que usa la cookie: así
 * el backend no puede colar aquí un `theme` que este proyecto no conoce
 * por el camino de la API, igual que no puede colarlo por el de la
 * cookie. Solo cambia el último paso —una respuesta de la API sin `id`
 * es un backend roto y merece un 502, no un `null` que alguien pinte
 * como si nada—.
 */
function toUser(value: unknown): SessionUser {
  const user = toSessionUser(value);

  if (!user) {
    throw new ApiError(502, "API_BAD_SHAPE", "The API returned a user without an id");
  }

  return user;
}

/**
 * Los ajustes tal y como los devuelve `PATCH /api/auth/settings`, con la
 * misma normalización que el usuario. Se releen de la respuesta en vez de
 * asumir lo que se mandó: el backend fusiona con lo que ya había, y esa
 * fila es la que manda.
 */
function toSettings(value: unknown): Pick<SessionUser, "theme" | "avatar"> {
  const settings = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

  return {
    theme: isThemeId(settings.theme) ? settings.theme : null,
    avatar: readPilotAvatar(settings.avatar),
  };
}

export interface AuthResult {
  user: SessionUser;
  accessToken: string;
  refreshToken: string;
  /** Caducidad en milisegundos, ya normalizada. */
  expiresAt: number;
}

/**
 * Desenvuelve `{ user, session }` a lo que la sesión necesita.
 *
 * Lo comparten el login y el registro porque el backend devuelve
 * exactamente la misma forma de sesión en los dos, y decidir qué hacer
 * con un token que no está o con una caducidad que el proveedor no
 * informa tiene que hacerse igual en ambos: si se hiciera en un sitio
 * sí y en el otro no, uno de los dos flujos dejaría de funcionar sin
 * que nadie lo notase hasta que le tocara.
 */
function toAuthResult(
  data: Record<string, unknown>,
  context: "login" | "register",
): AuthResult {
  const session =
    typeof data.session === "object" && data.session !== null
      ? (data.session as Record<string, unknown>)
      : {};

  const accessToken = str(session.accessToken);
  const refreshToken = str(session.refreshToken);

  if (!accessToken || !refreshToken) {
    throw new ApiError(
      502,
      "API_BAD_SHAPE",
      `The API returned a ${context} without tokens`,
    );
  }

  return {
    user: toUser(data.user),
    accessToken,
    refreshToken,
    // El backend da los segundos de Supabase; aquí ya van en milisegundos
    // porque es la unidad con la que `Date` razona. Un 0 significa que
    // el proveedor no dijo cuándo caduca, y en ese caso se usa una vida
    // corta y explícita en vez de "no caduca nunca".
    expiresAt:
      typeof session.expiresAt === "number" && session.expiresAt > 0
        ? session.expiresAt * 1000
        : Date.now() + 60 * 60 * 1000,
  };
}

/**
 * `POST /api/auth/login` — `{ email, password }` a cambio de `{ user, session }`.
 *
 * El `email` se normaliza aquí y no en el formulario para que coincida
 * con lo que hace el backend antes de validar: escribir
 * "  Ada@Example.COM " tiene que funcionar igual, y si la diferencia
 * de mayúsculas llegara al servidor produciría un 401 puzzling en vez
 * de un error de formato que sí se entiende.
 */
export async function apiLogin(credentials: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  const data = await call<Record<string, unknown>>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: credentials.email.trim().toLowerCase(),
      password: credentials.password,
    }),
  });

  return toAuthResult(data, "login");
}

/**
 * `POST /api/auth/register` — `{ email, password, name }` a cambio de
 * `{ user, session, emailConfirmationRequired }`.
 *
 * El resultado es o una sesión abierta o un aviso de que hay que
 * confirmar el correo, y por eso devuelve un discriminante en vez de
 * tokens a secas: si el proyecto de Supabase exige confirmar el email,
 * el backend responde 201 con `session: null` y este endpoint
 * `emailConfirmationRequired: true`. Dar por buena una cuenta sin
 * sesión —escribiendo una cookie vacía o saltándose el paso— dejaría al
 * usuario dentro de un perfil que a la primera comprobación le expulsa
 * sin explicación, así que esa es una respuesta de primer nivel y no un
 * error.
 *
 * El `name` va recortado porque el backend lo exige ya recortado (1 a 50
 * caracteres) y un espacio al final solo puede producir un 400 que el
 * usuario no sabría interpretar.
 */
export async function apiRegister(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ pending: true; user: SessionUser } | { pending: false; result: AuthResult }> {
  const data = await call<Record<string, unknown>>("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      name: input.name.trim(),
    }),
  });

  const user = toUser(data.user);

  if (data.session === null || data.session === undefined) {
    return { pending: true, user };
  }

  return { pending: false, result: toAuthResult(data, "register") };
}

/**
 * `GET /api/auth/me` — el usuario del portador del token.
 *
 * Se usa contra la API de Auth y no contra el JWT, así que un token
 * revocado en el servidor deja de valer aunque su firma cuadre. Por eso
 * es una comprobación de verdad y no un atajo: es la que decide si la
 * sesión que hay en la cookie sigue viva.
 */
export async function apiMe(accessToken: string): Promise<SessionUser> {
  const data = await call<Record<string, unknown>>("/api/auth/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return toUser(data);
}

/**
 * `PATCH /api/auth/settings` — guarda el theme y/o el avatar en la fila
 * `profiles` de esta cuenta.
 *
 * Solo se envían los campos que cambian: el backend fusiona lo que llega
 * con lo que ya había, así que un `theme` a secas no toca el avatar. Y el
 * avatar, si viene, viene entero —las dos columnas van juntas en la base
 * de datos—, que es lo que lleva la normalización de arriba.
 *
 * Devuelve los ajustes ya guardados y no lo que se mandó, porque quien
 * llama los necesita volver a poner en la cookie, y lo que vale es lo que
 * el servidor dice que tiene.
 */
export async function apiUpdateSettings(
  accessToken: string,
  input: { theme?: ThemeId; avatar?: PilotAvatar },
): Promise<Pick<SessionUser, "theme" | "avatar">> {
  const data = await call<Record<string, unknown>>("/api/auth/settings", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return toSettings(data);
}

/**
 * `PATCH /api/auth/profile` — cambia el nombre visible de esta cuenta.
 *
 * El nombre se recorta aquí igual que en el registro: el backend lo
 * exige ya recortado (1 a 50 caracteres) y un espacio al final solo
 * puede producir un 400 que nadie sabría interpretar. Devuelve el
 * usuario público ya actualizado, que es lo que la cookie necesita
 * para no quedarse vieja.
 *
 * Este endpoint lo tiene que exponer el backend. Si responde 404, no
 * es un fallo de esta llamada: es que el backend aún no acepta
 * renombres y hay que añadirlo allí.
 */
export async function apiUpdateProfile(
  accessToken: string,
  input: { name: string },
): Promise<SessionUser> {
  const data = await call<Record<string, unknown>>("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: input.name.trim() }),
  });

  return toUser(data);
}

/**
 * `DELETE /api/auth/profile` — borra la cuenta: piloto, marcas y
 * historial.
 *
 * Igual que el renombre, este endpoint lo tiene que exponer el backend.
 * Si responde 404, no es un fallo de esta llamada: es que el backend
 * aún no acepta borrados y hay que añadirlo allí. Quien llama borra
 * después la cookie, porque una cuenta que ya no existe no puede dejar
 * una sesión puesta.
 */
export async function apiDeleteAccount(accessToken: string): Promise<void> {
  await call<unknown>("/api/auth/profile", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}