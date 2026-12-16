"use server";

import { redirect } from "next/navigation";
import {
  apiGoogleLogin,
  apiLogin,
  apiLookupAccount,
  apiRegister,
  apiRequestRecovery,
  apiResetPassword,
  ApiError,
} from "@/lib/api";
import { isValidEmail } from "@/lib/input-validation";
import { PASSWORD_MAX_LENGTH, unmetPasswordRule } from "@/lib/password";
import { createSession, destroySession } from "@/lib/session";

/**
 * Iniciar y cerrar sesión.
 *
 * Server Actions y no una ruta `/api` a la que el formulario haga
 * `fetch`, por dos razones. La contraseña no sale del servidor: sale de
 * aquí, va al backend y se queda en un `Set-Cookie`; con un POST desde
 * el navegador pasaría por la red del cliente para acabar en el mismo
 * sitio. Y el `redirect` de una Action resuelve en el mismo viaje de
 * ida y vuelta la respuesta y la navegación, sin que haya que
 * coordinarlas desde el cliente.
 *
 * El estado que devuelve la Action es lo que el formulario pinta, así
 * que un fallo de login no es una excepción sino un `error` con texto.
 */

/** Lo que el formulario pinta tras un intento. */
export interface SignInState {
  /**
   * Qué pestaña produjo este estado.
   *
   * El formulario tiene una para entrar y otra para registrarse, y el
   * estado que devuelve `useActionState` sobrevive al cambio de
   * pestaña: no hay forma de resetearlo desde el cliente. Sin esto,
   * fallar el login y pulsar REGISTER dejaría el "Invalid credentials"
   * sobre el formulario de alta, un mensaje que no viene de ahí y que
   * además apunta al campo equivocado. Solo la Action sabe qué pestaña
   * se envió, así que lo dice ella.
   */
  intent: AuthIntent;
  error: string | null;
  /**
   * Aviso de que el intento salió bien pero no se puede iniciar sesión
   * todavía —la cuenta está creada y falta confirmar el correo—. Es un
   * estado de primera clase y no un éxito vacío: sin él, registrar en
   * un proyecto de Supabase con confirmación de email terminaría en un
   * `redirect` a un perfil al que el acceso real rebotará en un 403 en
   * cuanto se mire.
   */
  notice: string | null;
}

/** Las dos pestañas del formulario de acceso. */
export type AuthIntent = "signin" | "register";

/**
 * Un campo del formulario como string.
 *
 * `FormData.get` devuelve lo que venga: un string, un `File`, o un array
 * si el mismo nombre se envió dos veces. Solo el string es un valor de
 * campo, y cualquier otra cosa aquí acabaría mandándose al backend
 * dentro del cuerpo JSON.
 */
function field(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/**
 * A dónde llevar al piloto tras entrar.
 *
 * Solo se aceptan rutas internas. Sin esta comprobación, un
 * `?next=https://otro-sitio.example` montado a mano convierte nuestra
 * propia pantalla de login en phishing: el usuario teclea su contraseña
 * en una página nuestra y aterriza en la de otro. `//evil.example` es
 * protocolo-relativo y también sale, así que la barra inicial se
 * comprueba además del prefijo.
 */
function safeNext(value: FormDataEntryValue | null): string {
  const path = typeof value === "string" ? value.trim() : "";

  if (!path.startsWith("/") || path.startsWith("//")) {
    return "/profile";
  }

  return path;
}

/**
 * Traduce un fallo a algo que se pueda leer en la pantalla.
 *
 * Los mensajes del backend se muestran tal cual porque ya están
 * pensados para esto —un 401 es "Invalid credentials", no el código de
 * Supabase— y porque revelar más ayudaría a un atacante. Cualquier
 * otra cosa —`API_URL` sin poner, una excepción de red, un `throw`
 * suelto— se degrada a un mensaje genérico, porque la causa interna no
 * le sirve de nada a quien está escribiendo su correo y sí le serviría a
 * quien audiara la red.
 */
function messageFor(error: unknown, mode: "signin" | "register"): string {
  if (error instanceof ApiError) {
    /* Un 400 del backend trae el detalle por campo en `details` —"Email
       is not a valid email address"— que sí se entiende. En el login se
       genérica porque el único 400 posible ahí es "el correo o la
       contraseña no valen" y la versión larga no añade nada. En el
       registro no: el mismo status llega con el mensaje del proveedor
       para una contraseña débil ("Password should be at least 6
       characters"), y tragárselo dejaría a alguien que acaba de elegir
       su contraseña sin saber cuál es el mínimo. */
    if (error.status === 400 && mode === "signin") {
      return "Check the email and password and try again";
    }

    return error.message;
  }

  return "The authentication service is unavailable";
}

/**
 * Deja la causa real en el log del servidor (Vercel Function Logs).
 *
 * Al usuario se le sigue mostrando el mensaje genérico de `messageFor`
 * —la causa interna no le sirve y sí le serviría a quien auditara la
 * red—, pero sin esta línea un login roto es indistinguible desde
 * fuera: una `SESSION_SECRET` ausente y un `NEXT_PUBLIC_API_URL` mal
 * puesto fallan con el mismo texto en pantalla. Con ella, el log dice
 * cuál de los dos es.
 */
function logCause(intent: AuthIntent, error: unknown): void {
  const detail =
    error instanceof ApiError
      ? `${error.code} (status ${error.status}): ${error.message}`
      : error instanceof Error
        ? `${error.name}: ${error.message}`
        : String(error);

  console.error(`[auth] ${intent} failed: ${detail}`);
}

/** Lo que devuelve `lookupAccountAction`: si hay cuenta, o un error. */
export type LookupResult =
  | { exists: boolean; error: null }
  | { exists: null; error: string };

/**
 * Primer paso del login: ¿hay cuenta con este correo o nombre?
 * (`POST /api/auth/lookup`). Con cuenta, el formulario pide la
 * contraseña; sin cuenta y con un correo, abre el alta.
 */
export async function lookupAccountAction(identifier: unknown): Promise<LookupResult> {
  const trimmed = typeof identifier === "string" ? identifier.trim() : "";

  if (!trimmed) {
    return { exists: null, error: "Username or email is required" };
  }

  if (trimmed.length > 254) {
    return { exists: null, error: "That is too long for a username or email" };
  }

  try {
    return { exists: await apiLookupAccount(trimmed), error: null };
  } catch (error) {
    logCause("signin", error);
    return { exists: null, error: messageFor(error, "register") };
  }
}

export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  /* `String(...)` sobre lo que venga en el FormData y un `trim` antes de
     validar. Un campo que se envíe como array —`?email=a&email=b`— llega
     aquí como `FormDataEntryValue[]`, y sin esta normalización se
     colaría un array en el cuerpo JSON hacia el backend. */
  const identifier = field(formData, "identifier");
  const password = field(formData, "password");
  const next = safeNext(formData.get("next"));

  const trimmed = identifier.trim();

  if (!trimmed) {
    return { intent: "signin", error: "Username or email is required", notice: null };
  }

  if (!password) {
    return { intent: "signin", error: "Password is required", notice: null };
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return {
      intent: "signin",
      error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer`,
      notice: null,
    };
  }

  try {
    const { user, accessToken, refreshToken, expiresAt } = await apiLogin({
      identifier: trimmed,
      password,
    });

    await createSession({ user, accessToken, refreshToken, expiresAt });
  } catch (error) {
    logCause("signin", error);
    return { intent: "signin", error: messageFor(error, "signin"), notice: null };
  }

  /* Solo se llega aquí con sesión abierta. `redirect` lanza por dentro,
     así que no hace falta —ni se debe— devolver nada después: el
     `throw` es lo que corta el flujo y entrega la navegación. */
  redirect(next);
}

/**
 * Crea la cuenta: `POST /api/auth/register`.
 *
 * La misma forma que el login y por el mismo motivo —la contraseña
 * nace aquí, se queda en un `Set-Cookie`— con una diferencia de
 * destino: cuando el backend devuelve sesión se entra directamente, y
 * cuando devuelve `emailConfirmationRequired` no hay nada que abrir
 * todavía y la respuesta correcta es un aviso, no una redirección.
 *
 * Las reglas de contraseña se comprueban antes de llamar al backend
 * porque son las que el propio formulario muestra —el `pattern` y la
 * lista de requisitos, las dos desde `lib/password`—: una contraseña
 * débil no cuesta una ida y vuelta ni un rate limit del proveedor, y el
 * aviso sale en la misma pantalla. El backend las vuelve a validar igual
 * —esto es por respuesta rápida, no en lugar de su comprobación—.
 */
export async function registerAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const name = field(formData, "name").trim();
  const email = field(formData, "email").trim();
  const password = field(formData, "password");
  const confirm = field(formData, "confirmPassword");
  const next = safeNext(formData.get("next"));

  if (!name) {
    return { intent: "register", error: "Username is required", notice: null };
  }

  if (name.length > 50) {
    return {
      intent: "register",
      error: "Username must be 50 characters or fewer",
      notice: null,
    };
  }

  if (!email) {
    return { intent: "register", error: "Email is required", notice: null };
  }

  if (!isValidEmail(email)) {
    return { intent: "register", error: "Enter a valid email address", notice: null };
  }

  if (!password) {
    return { intent: "register", error: "Password is required", notice: null };
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return {
      intent: "register",
      error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer`,
      notice: null,
    };
  }

  /* La política entera —longitud, mayúscula, minúscula y número— sale de
     `lib/password`, el mismo módulo del que salen el `pattern` que el
     navegador evalúa y la lista que se enseña bajo el campo. Se comprueba
     aquí para no gastar una ida y vuelta ni un rate limit del proveedor con
     una contraseña que el formulario ya sabía que no servía, y para que el
     aviso diga *qué* falta: "Password must have one number" es accionable,
     un "contraseña débil" obliga a adivinar. El backend vuelve a validar
     lo suyo —esto es por respuesta rápida, no en lugar de su comprobación—,
     y solo aplica el mínimo de 6 de Supabase, no las tres clases. */
  const unmet = unmetPasswordRule(password);

  if (unmet) {
    return {
      intent: "register",
      error: `Password must have ${unmet.requirement}`,
      notice: null,
    };
  }

  /* Confirmar la contraseña no lo hace el backend —no sabe nada de
     formularios—, así que es toda responsabilidad de aquí. Sin esta
     comparación, un doble clic o un autocompletado que se equivoca de
     campo deja una cuenta que nadie puede entrar, y descubrirlo exige
     un intento de login y un 401 que no dice nada del registro. */
  if (password !== confirm) {
    return { intent: "register", error: "Passwords do not match", notice: null };
  }

  try {
    const result = await apiRegister({ email, password, name });

    /* Cuenta creada, sesión pendiente de confirmar el correo. Se
       devuelve el aviso y no se abre cookie: una cookie sin token
       dejaría al usuario dentro de un perfil que luego no es suyo. */
    if (result.pending) {
      return {
        intent: "register",
        error: null,
        notice:
          "ACCOUNT CREATED — CHECK YOUR INBOX TO CONFIRM THE EMAIL, THEN SIGN IN",
      };
    }

    const { user, accessToken, refreshToken, expiresAt } = result.result;

    await createSession({ user, accessToken, refreshToken, expiresAt });
  } catch (error) {
    /* El 409 —el correo ya existe— se muestra tal cual porque es la
       única forma de que quien intenta registrarse con un correo que ya
       tiene cuenta sepa que lo que le falta es entrar, no volver a
       registrarse. El backend lo garantiza a propósito. */
    logCause("register", error);
    return {
      intent: "register",
      error: messageFor(error, "register"),
      notice: null,
    };
  }

  redirect(next);
}

/**
 * Traduce un fallo de Google a algo que se pueda leer en la pantalla.
 *
 * Se decide por `status`/`code` y no por el texto: el backend distingue
 * token falso de token caducado solo en el mensaje ("failed" vs
 * "expired"), pero para la UI ambos son "pide uno fresco e inténtalo de
 * nuevo". Un 503 significa proveedor no activado en Supabase, que es
 * configuración y no culpa de quien pincha el botón.
 */
function googleMessageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return "Google sign-in failed to start, try again";
    }

    if (error.status === 401) {
      return "Could not sign in with Google, try again";
    }

    if (error.status === 429) {
      return "Too many attempts, wait a moment and try again";
    }

    return error.message;
  }

  return "The authentication service is unavailable";
}

/**
 * Entra con Google: canjea el `idToken` de GIS por sesión y abre cookie.
 *
 * No es un `useActionState` con `FormData` como `signInAction`: el
 * `idToken` llega por callback JS de Google, no por submit de
 * formulario, así que esta Action recibe strings y devuelve `{ error }`
 * en vez de redirigir. Quien llama navega a `next` solo si `error` es
 * `null`, lo que garantiza que la cookie ya quedó puesta (viaja en la
 * respuesta de la Action) antes de pisar una ruta privada.
 *
 * El `idToken` no se guarda en ningún sitio: tras el canje ya no sirve
 * para nada y viviría ~1h en manos equivocadas.
 */
export async function googleSignInAction(
  idToken: string,
): Promise<{ error: string | null }> {
  const token = typeof idToken === "string" ? idToken.trim() : "";

  if (!token || token.length > 8000) {
    return { error: "Could not sign in with Google, try again" };
  }

  try {
    const { user, accessToken, refreshToken, expiresAt } =
      await apiGoogleLogin({ idToken: token });

    await createSession({ user, accessToken, refreshToken, expiresAt });
  } catch (error) {
    logCause("signin", error);
    return { error: googleMessageFor(error) };
  }

  return { error: null };
}

/**
 * Cierra sesión y devuelve al piloto a la portada.
 *
 * A `/` y no a `/signin`: la portada es el menú (jugar, invitado,
 * crear cuenta) y sin sesión enseña su cara de invitada —dock con
 * persona, PLAY pidiendo entrada—, que es señal bastante de que la
 * sesión se fue.
 */
export async function signOutAction(): Promise<void> {
  await destroySession();

  redirect("/");
}

/** Lo que pinta el formulario de "he olvidado mi contraseña". */
export interface RecoveryState {
  error: string | null;
  notice: string | null;
}

/** Lo que pinta el formulario de contraseña nueva. */
export interface ResetState {
  error: string | null;
  notice: string | null;
  /**
   * El enlace no vale o caducó y hay que pedir otro. Separa el caso del
   * error de formulario: un `401` no se arregla reescribiendo la
   * contraseña, solo volviendo a `/forgot-password`.
   */
  needsResend: boolean;
}

/**
 * El `redirectTo` que recibe Supabase con el enlace de recuperación.
 *
 * Sale de `NEXT_PUBLIC_SITE_URL` + `/reset-password`: es explícito y no
 * depende del `origin` que mande el cliente ni de cabeceras detrás de un
 * proxy. Supabase lo valida contra su allowlist (`Redirect URLs`), así
 * que un valor manipulado se rechaza en el proveedor. Sin la variable se
 * omite y el backend usa la `Site URL` del proyecto.
 */
function recoveryRedirectTo(): string | undefined {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");

  return site ? `${site}/reset-password` : undefined;
}

function recoveryMessageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return error.message;
    }

    if (error.status === 429) {
      return "Too many attempts, wait a moment and try again";
    }

    if (error.status >= 500 || error.code === "API_UNREACHABLE") {
      return "The authentication service is unavailable";
    }

    return error.message;
  }

  return "The authentication service is unavailable";
}

function resetMessageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return "This link is invalid or expired, request a new one";
    }

    if (error.status === 400) {
      return error.message;
    }

    if (error.status === 429) {
      return "Too many attempts, wait a moment and try again";
    }

    return error.message;
  }

  return "The authentication service is unavailable";
}

/**
 * Pide el email de recuperación: `POST /api/auth/password/recover`.
 *
 * Responde siempre `200` exista o no la cuenta, así que el aviso de éxito
 * es genérico a propósito —un "este correo no existe" anularía la
 * protección contra enumeración del backend—.
 */
export async function requestRecoveryAction(
  _previous: RecoveryState,
  formData: FormData,
): Promise<RecoveryState> {
  const email = field(formData, "email").trim();

  if (!email) {
    return { error: "Email is required", notice: null };
  }

  if (!isValidEmail(email)) {
    return { error: "Enter a valid email address", notice: null };
  }

  try {
    await apiRequestRecovery({ email, redirectTo: recoveryRedirectTo() });
  } catch (error) {
    logCause("signin", error);
    return { error: recoveryMessageFor(error), notice: null };
  }

  return {
    error: null,
    notice: "IF THIS EMAIL IS REGISTERED, WE HAVE SENT YOU THE LINK",
  };
}

/**
 * Fija la contraseña nueva: `POST /api/auth/password/reset`.
 *
 * El `token` es el `access_token` del fragmento del enlace y demuestra la
 * propiedad del correo, así que no se pide la contraseña anterior. La
 * política es la misma que la del registro (`lib/password`) y se
 * comprueba antes de llamar al backend por el mismo motivo: respuesta
 * rápida sin gastar rate limit. La confirmación es local, el backend no
 * sabe nada de formularios.
 */
export async function resetPasswordAction(
  _previous: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const token = field(formData, "token").trim();
  const newPassword = field(formData, "newPassword");
  const confirm = field(formData, "confirmPassword");

  if (!token || token.length > 8000) {
    return {
      error: "This link is invalid or expired, request a new one",
      notice: null,
      needsResend: true,
    };
  }

  if (!newPassword) {
    return {
      error: "Password is required",
      notice: null,
      needsResend: false,
    };
  }

  if (newPassword.length > PASSWORD_MAX_LENGTH) {
    return {
      error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer`,
      notice: null,
      needsResend: false,
    };
  }

  const unmet = unmetPasswordRule(newPassword);

  if (unmet) {
    return {
      error: `Password must have ${unmet.requirement}`,
      notice: null,
      needsResend: false,
    };
  }

  if (newPassword !== confirm) {
    return {
      error: "Passwords do not match",
      notice: null,
      needsResend: false,
    };
  }

  try {
    await apiResetPassword({ token, newPassword });
  } catch (error) {
    logCause("signin", error);
    const expired =
      error instanceof ApiError && error.status === 401;

    return {
      error: resetMessageFor(error),
      notice: null,
      needsResend: expired,
    };
  }

  return {
    error: null,
    notice: "PASSWORD CHANGED — SIGN IN WITH THE NEW ONE",
    needsResend: false,
  };
}
