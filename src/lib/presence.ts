"use client";

/**
 * La presencia de un piloto, y la única regla que la decide.
 *
 * Va en un módulo aparte porque la necesitan dos pantallas —el chat, que
 * la enseña en la cabecera del hilo, y la de amigos, que la enseña en
 * cada fila— y porque la regla no es de ninguna de las dos: es de los
 * datos. Una copia en cada pantalla es la forma más rápida de que una
 * diga «ONLINE» y la otra «OFFLINE» del mismo piloto.
 *
 * ── POR QUÉ NO ES PRESENCIA REAL ───────────────────────────────
 * El backend no tiene quién está conectado —`docs/BACKEND-PEDIDO.md` lo
 * deja fuera de alcance—, así que lo que se deduce sale de
 * `lastSignInAt`, que es el último inicio de sesión o refresco de token
 * de Supabase. No es la última actividad: un piloto con la pestaña
 * abierta no sube ese campo salvo al renovar el token, que por defecto
 * es cada hora. Los cortes son generosos a propósito, y lo que dicen es
 * «ha entrado hace poco», no «está mirando ahora mismo».
 */

/** Cuánto de aquí está el piloto, según lo último que se sabe de él. */
export type Presence = "online" | "recently" | "offline";

/**
 * La presencia, deducida de cuándo se vio al piloto por última vez.
 *
 * No recibe la fila entera porque no la necesita: lo único que decide
 * es `lastSeenAt`, que ya es un número. Quien la llama pasa
 * `pilot.lastSeenAt` y no `pilot`, y eso es lo que la mantiene igual de
 * usable en una lista de amigos que en una conversación.
 */
export function presenceFrom(lastSeenAt: number | null): Presence {
  /* Sin `lastSignInAt` no hay nada que decir, y lo que se dice es que no
     está aquí: un `online` inventado es la clase de mentira que hace que
     alguien espere una respuesta que no va a llegar. */
  if (lastSeenAt === null) return "offline";

  const ago = Date.now() - lastSeenAt;

  /* OJO, y hay que decirlo en voz alta: `lastSignInAt` de Supabase es el
     último INICIO DE SESIÓN o refresco de token, no la última actividad.
     Supabase refresca el access token cuando va a caducar —por defecto,
     cada hora—, así que un piloto con la pestaña abierta sube ese campo
     cada hora como mucho. Con eso en mente los cortes son generosos a
     propósito: cinco minutos es «acaba de entrar» y una semana es
     «ronda el vez», y lo que hay en medio es «ha entrado esta semana»,
     que es exactamente lo que se puede afirmar. */
  if (ago <= 5 * 60_000) return "online";
  if (ago <= 7 * 24 * 60 * 60_000) return "recently";

  return "offline";
}

/**
 * Lo que se escribe por presencia.
 *
 * Las tres se enseñan en mayúsculas porque es la voz de la interfaz del
 * proyecto, y ninguna de las tres es un estado exacto: «ONLINE» es «ha
 * entrado hace cinco minutos» y «OFFLINE» es «no lo ha hecho en una
 * semana», que es todo lo que se puede afirmar sin un servidor de
 * presencia.
 */
export const PRESENCE_LABEL: Record<Presence, string> = {
  online: "ONLINE",
  recently: "LAST SEEN RECENTLY",
  offline: "OFFLINE",
};
