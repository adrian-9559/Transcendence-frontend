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
 * error }`—, pero desenvolverlo ya no es cosa de este archivo: vive en
 * `api-client.ts`, compartido con el cliente de amigos y chat.
 *
 * Cuatro rutas: `login`, `register`, `me` y `settings`, más `recover` y
 * `reset`. Las dos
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
import { ApiError, call } from "@/lib/api-client";
import { isValidEmail } from "@/lib/input-validation";

/* El transporte —la URL, el sobre `{ success, data, error }` y el
   `ApiError`— está en `api-client.ts`, no aquí: el cliente de amigos y
   chat (`social.ts`) habla con el mismo backend con el mismo sobre, y
   desenvolverlo dos veces es como un día el chat empieza a tratar un 404
   como si fuera un 503. Se reexporta para que quien ya importa `ApiError`
   de aquí siga haciéndolo desde el mismo sitio. */
export { ApiError } from "@/lib/api-client";

/* Los valores válidos de los ajustes son las listas del proyecto, no las
   del backend: el backend valida con las suyas, que están escritas a mano
   y se desincronizan solas. Aquí se normaliza con las nuestras para que
   un valor desconocido no llegue nunca a pintar. */
import { readPilotAvatar, type PilotAvatar } from "@/data/eye";
import { isThemeId, type ThemeId } from "@/data/themes";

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
 * `POST /api/auth/login` — `{ email|username, password }` a cambio de `{ user, session }`.
 *
 * El backend distingue las dos formas por la clave del cuerpo, así que
 * no basta con mandar siempre `{ email: valor }`: un username sería
 * rechazado antes de comprobar la contraseña.
 */
export async function apiLogin(credentials: {
  identifier: string;
  password: string;
}): Promise<AuthResult> {
  const identifier = credentials.identifier.trim();
  const body = isValidEmail(identifier)
    ? { email: identifier.toLowerCase(), password: credentials.password }
    : { username: identifier, password: credentials.password };

  const data = await call<Record<string, unknown>>(
    "/api/auth/login",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    { retries: 1 },
  );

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
  const data = await call<Record<string, unknown>>(
    "/api/auth/register",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        name: input.name.trim(),
      }),
    },
    { retries: 1 },
  );

  const user = toUser(data.user);

  if (data.session === null || data.session === undefined) {
    return { pending: true, user };
  }

  return { pending: false, result: toAuthResult(data, "register") };
}

/**
 * `POST /api/auth/google` — canjea el `idToken` de Google Identity
 * Services por `{ user, session }`.
 *
 * El backend responde con exactamente la misma forma que el login, así
 * que se reutiliza `toAuthResult`: misma normalización de caducidad,
 * mismos errores de forma. Google ya verificó el email, por eso aquí
 * nunca hay `pending` como en el registro.
 *
 * El `name` opcional solo se usa en la primera entrada; después lo
 * manda el perfil (`PATCH /api/auth/profile`).
 */
export async function apiGoogleLogin(input: {
  idToken: string;
  name?: string;
}): Promise<AuthResult> {
  const body: Record<string, string> =
    input.name && input.name.trim()
      ? { idToken: input.idToken, name: input.name.trim() }
      : { idToken: input.idToken };

  const data = await call<Record<string, unknown>>(
    "/api/auth/google",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    { retries: 1 },
  );

  return toAuthResult(data, "login");
}

/**
 * `POST /api/auth/password/recover` — pide el email de recuperación.
 *
 * Responde siempre `200 { sent: true }`, exista o no la cuenta: es lo que
 * impide enumerar correos. Solo el rate limit (429) y la caída del
 * proveedor (503) se revelan, más el 400 de validación (email mal,
 * `redirectTo` no-URL, campo extra).
 */
export async function apiRequestRecovery(input: {
  email: string;
  redirectTo?: string;
}): Promise<void> {
  const body: Record<string, string> = {
    email: input.email.trim().toLowerCase(),
  };

  if (input.redirectTo) {
    body.redirectTo = input.redirectTo;
  }

  await call<{ sent: true }>("/api/auth/password/recover", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * `POST /api/auth/lookup` — ¿hay cuenta con este correo o nombre?
 *
 * Primer paso del login: según la respuesta se pide la contraseña o se
 * abre el alta. Con un reintento como el login: suele ser la primera
 * llamada de la visita y es la que despierta al backend dormido.
 */
export async function apiLookupAccount(identifier: string): Promise<boolean> {
  const data = await call<{ exists?: unknown }>(
    "/api/auth/lookup",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: identifier.trim().toLowerCase() }),
    },
    { retries: 1 },
  );

  return data.exists === true;
}

/**
 * `POST /api/auth/password/reset` — fija la contraseña nueva con el token
 * del enlace de recuperación (el `access_token` del fragmento
 * `#access_token=…&type=recovery`).
 *
 * La contraseña sigue la misma política que el registro. Al resetear se
 * revocan además las demás sesiones. `401` si el token no vale o caducó
 * (~1 h de vida).
 */
export async function apiResetPassword(input: {
  token: string;
  newPassword: string;
}): Promise<void> {
  await call<{ reset: true }>("/api/auth/password/reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token: input.token,
      newPassword: input.newPassword,
    }),
  });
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
 * `PATCH /api/auth/profile` — cambia el nombre y/o el correo de esta cuenta.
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
  input: { name: string; email: string },
): Promise<SessionUser> {
  const data = await call<Record<string, unknown>>("/api/auth/profile", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
    }),
  });

  return toUser(data.user ?? data);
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