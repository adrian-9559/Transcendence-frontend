"use client";

import { useSyncExternalStore } from "react";
import { decodeHint, HINT_COOKIE } from "@/lib/session-keys";

/**
 * El estado de sesión que el navegador puede leer sin pedir nada.
 *
 * Lee la cookie duplicada `ll.session.hint`, que lleva el correo y nada
 * más. Existe por una razón muy concreta: el dock dibuja un icono
 * distinto según haya sesión o no, y ese icono se pinta en el servidor,
 * que no puede leer una cookie `httpOnly`. Con el duplicado, el primer
 * render ya acierta y el ojo no parpadea de persona a avatar al entrar.
 *
 * Esto es una pista de pintado, no una autoridad. La autoridad es la
 * cookie cifrada, que solo el servidor abre, y quien confirma es
 * `GET /api/auth/session`. Por eso `AuthProvider` no decide nada con lo
 * que hay aquí: solo evita un parpadeo mientras espera la respuesta.
 *
 * Se suscribe con el mismo contrato que los ajustes —instantánea
 * cacheada, suscriptores, y una instantánea de servidor para la
 * hidratación—, porque durante la hidratación React tiene que pintar
 * exactamente lo que pintó el servidor, y el servidor no puede ver
 * `document.cookie`. Sin esa instantánea fija, React protestaría por un
 * desajuste que aquí no es un error: la segunda línea simplemente sabe
 * más que la primera.
 */

const listeners = new Set<() => void>();

/** Envolto en un objeto para tener un "ya leído" explícito: la
    instantánea es `null` cuando no hay cookie, y un `??=` sobre ella
    volvería a `document.cookie` en cada render. */
let cached: { value: string | null } | null = null;

function readCookie(): string | null {
  try {
    for (const part of document.cookie.split(";")) {
      const [name, ...rest] = part.split("=");
      if (name.trim() === HINT_COOKIE) {
        return decodeHint(rest.join("="));
      }
    }
  } catch {
    // `document.cookie` no disponible: nadie ha iniciado sesión.
  }

  return null;
}

function getSnapshot(): string | null {
  cached ??= { value: readCookie() };
  return cached.value;
}

/** Lo que ve el servidor: no hay cookie que leer. */
function getServerSnapshot(): string | null {
  return null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

/** Obliga a releer la cookie. Lo llama el provider tras cada respuesta del servidor. */
export function invalidateHint() {
  cached = null;

  for (const listener of listeners) listener();
}

/** El correo de la pista, o `null` si no hay cookie. Instantánea, no consulta. */
export function useSessionHint(): string | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}