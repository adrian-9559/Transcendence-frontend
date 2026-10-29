/**
 * Los nombres de las cookies de sesión y el formato de la que sí puede
 * leer JavaScript.
 *
 * Van en su propio módulo porque los necesitan tres entornos que no
 * comparten nada más: el servidor (`session.ts`, que usa `node:crypto`),
 * el proxy (`proxy.ts`, que corre en su propio runtime y no puede
 * importar `next/headers`) y el navegador (`session-hint.ts`). Aquí solo
 * hay constantes y funciones puras, así que importarlo desde cualquiera
 * de los tres es seguro; si el formato de la cookie cambiara, lo
 * cambiaría un solo sitio.
 */

import { readPilotAvatar, type PilotAvatar } from "@/data/eye";
import { isThemeId, type ThemeId } from "@/data/themes";

/* Los dos imports de arriba solo traen tipos y listas de constantes: ni
   servidor, ni red, ni `node:crypto`. Por eso el proxy puede seguir
   importando este módulo en su propio runtime. */

/** La sesión de verdad: tokens cifrados, `httpOnly`, la única autorizada. */
export const SESSION_COOKIE = "ll.session";

/** El duplicado que el navegador puede leer. Ver `session-hint.ts`. */
export const HINT_COOKIE = "ll.session.hint";

/**
 * El usuario tal y como lo expone el backend en su forma pública: su
 * identidad y sus ajustes. Lo que la interfaz necesita pintar y nada
 * más — ni tokens, ni `raw_app_meta_data`, ni factores de MFA, que son
 * del proveedor y no salen del servidor.
 *
 * `name`, `theme` y `avatar` son `| null` y no strings porque así
 * llegan: el nombre vive en los metadatos del registro y los ajustes en
 * la fila `profiles`, y las cuentas anteriores a cada uno de esos
 * campos no los tienen. La ausencia se dice en el tipo en vez de
 * fingirse con una cadena vacía, porque un nombre en blanco y un nombre
 * que no existe no se pueden pintar igual.
 */
export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  /** Acento de color, o `null` si esta cuenta nunca eligió uno. */
  theme: ThemeId | null;
  /** Forma y ojos, o `null` si esta cuenta nunca eligió unos. */
  avatar: PilotAvatar | null;
  /** Nivel del piloto, o `null` si el backend aún no lo calcula. */
  level: number | null;
  /** URL de la foto de perfil, o `null` si usa el avatar (blobatar). */
  avatarUrl: string | null;
}

/** Un string no vacío, o `null`. */
function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * La identidad tal y como debe salir de cualquier sitio que la lea: una
 * respuesta del backend, una cookie, el JSON de la ruta de sesión.
 *
 * Un solo normalizador para los tres, y no uno por consumidor, porque
 * cada campo que se lee en un sitio y no en el otro acaba siendo un
 * `undefined` silencioso por un camino y un `null` por el otro —y el
 * `null` es el que el tipo promete. Aquí se decide una sola vez qué es
 * un usuario y qué no lo es.
 *
 * `null` significa "esto no es un usuario": sin `id` no hay a quién
 * preguntar. Los demás campos se rellenan con su valor vacío y se
 * declaran, porque una cuenta sin correo —los usuarios de teléfono de
 * Supabase— es una cuenta válida.
 */
export function toSessionUser(value: unknown): SessionUser | null {
  if (typeof value !== "object" || value === null) return null;

  const user = value as Record<string, unknown>;
  const id = text(user.id);

  if (!id) return null;

  return {
    id,
    email: typeof user.email === "string" ? user.email : "",
    name: text(user.name),
    theme: isThemeId(user.theme) ? user.theme : null,
    avatar: readPilotAvatar(user.avatar),
    level: typeof user.level === "number" && Number.isFinite(user.level) ? user.level : null,
    avatarUrl: text(user.avatarUrl) ?? text(user.avatar_url),
  };
}

/**
 * El valor que se escribe en el duplicado: el correo, recortado y tal
 * cual.
 *
 * Sin `encodeURIComponent` a propósito. Quien escribe la cookie ya se
 * encarga de codificarla al serializar el `Set-Cookie`, así que
 * codificar aquí además produce `ada%2540example.com`: el navegador
 * devuelve esa cadena tal cual, un solo `decodeURIComponent` deja
 * `ada%40example.com`, que no parece un correo, `decodeHint` lo
 * descarta y la pista no vale para nada. El efecto era invisible
 * porque `AuthProvider` la CONFIRMA con el servidor —el dock acaba
 * mostrando el icono bueno igual, un instante después—, pero el
 * primer fotograma, que es justo lo que la pista existe para arreglar,
 * salía con el icono de invitado.
 */
export function encodeHint(email: string): string {
  return email.trim();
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
    /* Un solo `decodeURIComponent`, y no más: quien escribió la cookie
       ya la dejó codificada, y esto es el desemparejamiento, no una
       segunda vuelta. Con dos, un correo escrito dos veces se
       convertiría en otro distinto sin que nada lo pidiera. */
    email = decodeURIComponent(value).trim();
  } catch {
    // Un `%` suelto hace throwing a `decodeURIComponent`.
    return null;
  }

  return email.includes("@") ? email : null;
}