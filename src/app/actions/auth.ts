"use server";

import { redirect } from "next/navigation";
import { apiLogin, ApiError } from "@/lib/api";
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
  error: string | null;
}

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
function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      // El backend responde 400 con el detalle de campo en `details`.
      // El formulario solo necesita el mensaje.
      return "Check the email and password and try again";
    }

    return error.message;
  }

  return "The authentication service is unavailable";
}

export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  /* `String(...)` sobre lo que venga en el FormData y un `trim` antes de
     validar. Un campo que se envíe como array —`?email=a&email=b`— llega
     aquí como `FormDataEntryValue[]`, y sin esta normalización se
     colaría un array en el cuerpo JSON hacia el backend. */
  const email = field(formData, "email");
  const password = field(formData, "password");
  const next = safeNext(formData.get("next"));

  const trimmed = email.trim();

  if (!trimmed) {
    return { error: "Email is required" };
  }

  if (!password) {
    return { error: "Password is required" };
  }

  try {
    const { user, accessToken, refreshToken, expiresAt } = await apiLogin({
      email: trimmed,
      password,
    });

    await createSession({ user, accessToken, refreshToken, expiresAt });
  } catch (error) {
    return { error: messageFor(error) };
  }

  /* Solo se llega aquí con sesión abierta. `redirect` lanza por dentro,
     así que no hace falta —ni se debe— devolver nada después: el
     `throw` es lo que corta el flujo y entrega la navegación. */
  redirect(next);
}

/**
 * Cierra sesión y devuelve al piloto al login.
 *
 * A `/signin` y no a la portada porque el cambio tiene que verse: caer
 * en la portada deja al usuario sin ninguna señal de que su sesión se
 * fue, y lo más probable es que piense que el botón no funcionó.
 * Volver a entrar es una segunda pulsación y ya está en la pantalla
 * adecuada.
 */
export async function signOutAction(): Promise<void> {
  await destroySession();

  redirect("/signin");
}