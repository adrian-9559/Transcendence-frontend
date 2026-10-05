/**
 * Los nombres de las cookies de sesión y el formato de la que sí puede
 * leer JavaScript.
 *
 * Van en su propio módulo porque los necesitan tres entornos que no
 * comparten nada más: el servidor (`session.ts`, que usa `node:crypto`),
 * el proxy (`proxy.ts`, que corre en su propio runtime y no puede
 * importar `next/headers`) y el navegador (`session-hint.ts`). Aquí solo
 * hay constantes y dos funciones puras, así que importarlo desde
 * cualquiera de los tres es seguro; si el formato de la cookie cambiara,
 * lo cambiaría un solo sitio.
 */

/** La sesión de verdad: tokens cifrados, `httpOnly`, la única autorizada. */
export const SESSION_COOKIE = "ll.session";

/** El duplicado que el navegador puede leer. Ver `session-hint.ts`. */
export const HINT_COOKIE = "ll.session.hint";

/**
 * El usuario tal y como lo expone el backend en su forma pública: un
 * identificador y un correo. Lo que la interfaz necesita pintar y nada
 * más — ni tokens, ni `raw_app_meta_data`, ni factores de MFA, que son
 * del proveedor y no salen del servidor.
 */
export interface SessionUser {
  id: string;
  email: string;
}

/** El duplicado lleva el correo, que la página del perfil ya muestra. */
export function encodeHint(email: string): string {
  return encodeURIComponent(email.trim());
}

/**
 * Lee el correo del duplicado. Devuelve `null` ante cualquier cosa que no
 * sea un correo de una pieza —una cookie cortada, un `encodeURIComponent`
 * a medias, un valor escrito a mano— porque un duplicado que no se
 * entiende no es una sesión: es basura, y tratar la basura como sesión es
 * justo el fallo que este duplicado no debe poder cometer.
 */
export function decodeHint(value: string | null | undefined): string | null {
  if (!value) return null;

  let email: string;
  try {
    email = decodeURIComponent(value).trim();
  } catch {
    // Un `%` suelto hace throwing a `decodeURIComponent`.
    return null;
  }

  return email.includes("@") ? email : null;
}