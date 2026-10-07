"use client";

import { useEffect, useSyncExternalStore } from "react";

/** El piloto de la sesión abierta, o null si no hay sesión.

    No hay backend todavía: /signin solo abre la bandera y lleva
    a /game. Lo que hace
    falta para que la interfaz distinga "hay piloto" de "no hay piloto"
    es una bandera persistente, y para eso basta localStorage.

    Se lee con el mismo contrato que los ajustes —una instantánea
    cacheada, suscriptores, y un snapshot de servidor para la
    hidratación— porque el dock se pinta en el servidor, que no puede
    ver localStorage. Sin ese snapshot fijo, el servidor entregaría el
    icono de persona y el cliente el del avatar, y React protestaría
    por un desajuste que aquí no es un error: es simplemente que la
    segunda línea sabe más que la primera. */

export const SESSION_KEY = "ll.session";

const listeners = new Set<() => void>();

/** Envuelto en un objeto para tener un "ya leído" explícito: la
    instantánea es null cuando no hay sesión, y un `??=` sobre ella
    volvería a localStorage en cada render. */
let cached: { value: string | null } | null = null;

function readStored(): string | null {
  try {
    const pilot = window.localStorage.getItem(SESSION_KEY)?.trim();
    return pilot ? pilot : null;
  } catch {
    // Almacenamiento no disponible (modo privado): nadie ha iniciado sesión.
    return null;
  }
}

function getSnapshot(): string | null {
  cached ??= { value: readStored() };
  return cached.value;
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function commit(pilot: string | null) {
  cached = { value: pilot };

  try {
    if (pilot) {
      window.localStorage.setItem(SESSION_KEY, pilot);
    } else {
      window.localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Sin persistencia: la sesión vive solo en esta pestaña.
  }

  for (const listener of listeners) listener();
}

/** Abre sesión. `pilot` es lo que el formulario escribió —el nombre de
    llamada, o el correo si no lo hay— y no se vacía nunca: un string
    en blanco es indistinguishable de no tener sesión. */
export function signIn(pilot: string) {
  const name = pilot.trim();
  if (name) commit(name);
}

export function signOut() {
  commit(null);
}

export function useSession(): string | null {
  const pilot = useSyncExternalStore(subscribe, getSnapshot, () => null);

  /* Otra pestaña inicia o cierra sesión: `storage` no llega a la que
     la hizo, y sin esto cada pestaña se quedaría con la suya. */
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key !== SESSION_KEY) return;
      cached = null;
      for (const listener of listeners) listener();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  return pilot;
}
