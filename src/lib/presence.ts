"use client";

import { useSyncExternalStore } from "react";
import type { DictKey } from "./i18n";

/**
 * La presencia de un piloto, la única regla que la decide, y el estado
 * del que sale la respuesta.
 *
 * Va en un módulo aparte porque lo usan tres pantallas —el chat, la de
 * amigos y el widget— y porque la regla no es de ninguna de las tres: es
 * de los datos. Una copia en cada pantalla es la forma más rápida de que
 * una diga «ONLINE» y la otra «OFFLINE» del mismo piloto.
 *
 * ── POR QUÉ HAY DOS FUENTES ────────────────────────────────────
 * La que manda es el registro de conexiones del backend: quién tiene el
 * WebSocket de chat abierto AHORA. Eso es presencia de verdad, y llega
 * por el mismo socket en dos frames —`presence` con la lista entera tras
 * autenticar, y `presence_changed` con cada entrada y salida— que
 * `lib/chat-socket.ts` traduce a `setOnline` y `changePresence`.
 *
 * La de respaldo es `lastSignInAt`, el último inicio de sesión o
 * refresco de token de Supabase —que NO es la última actividad, sino
 * cuándo escribió su contraseña por última vez—. Se usa mientras el
 * registro no llegue: backend desplegado sin este cambio, socket caído,
 * o autenticación que todavía no ha terminado. Es lo que había antes, y
 * se queda aquí para que desplegar el backend por partes no rompa nada.
 *
 * ── POR QUÉ EL ESTADO LLEVA UNA EDAD ───────────────────────────
 * Porque una etiqueta tiene que envejecer sola. «HA ESTADO POR AQUÍ
 * HACE POCO» deja de ser verdad a los quince minutos, y aunque nadie
 * se conecte ni se desconecte. React solo repinta cuando lo que devuelve
 * `usePresence` CAMBIA, y los conectados no cambian con el tiempo: por
 * eso el estado lleva `age`, un contador que avanza solo. No lo lee
 * nadie —su único trabajo es que el objeto sea nuevo— y es lo que hace
 * que un piloto que se fue pase a OFFLINE sin que haya que recargar.
 */

/** Cuánto de aquí está el piloto, según lo último que se sabe de él. */
export type Presence = "online" | "recently" | "offline";

/**
 * Una lectura de la presencia.
 *
 * No es una foto de un piloto sino de todos: la misma sirve para la
 * lista de amigos, para la lista de conversaciones y para la cabecera,
 * y no hay dos que puedan contradecirse porque solo hay una.
 */
export interface PresenceState {
  /**
   * Los pilotos que tienen el chat abierto, o `null` mientras el
   * backend no lo haya dicho.
   *
   * El `null` es una cosa distinta de un conjunto vacío, y esa
   * diferencia es toda la garantía de que se puede desplegar esto antes
   * que el backend: `null` significa «no lo sé» y cae a la regla de
   * respaldo, mientras que un conjunto vacío significaría «no hay
   * nadie», que es una afirmación sobre el mundo.
   */
  online: ReadonlySet<string> | null;
  /** Solo avanza con el tiempo. Ver el bloque de arriba. */
  age: number;
}

/** Lo que la regla necesita de un piloto: a quién se mira y cuándo se le vio. */
export interface PresenceSubject {
  id: string;
  /** Último inicio de sesión en ms, o `null` si nunca entró. */
  lastSeenAt: number | null;
}

/* ── LOS CORTES ──────────────────────────────────────────────── */

/**
 * El que no está conectado pero que acaba de estar.
 *
 * Se mide desde el último inicio de sesión, que no es la última
 * actividad: quince minutos es «se fue hace un momento» con un dato
 * que se mueve cada vez que alguien vuelve a entrar, y es la ventana
 * que separa «se fue» de «lleva fuera un rato».
 */
const RECENTLY_WINDOW = 15 * 60_000;

/**
 * Los cortes de la regla de RESPALDO, que son los de siempre.
 *
 * OJO, y hay que decirlo en voz alta: `lastSignInAt` de Supabase es el
 * último INICIO DE SESIÓN o refresco de token, no la última actividad.
 * Supabase refresca el access token cuando va a caducar —por defecto,
 * cada hora—, así que un piloto con la pestaña abierta sube ese campo
 * cada hora como mucho. Con eso en mente cinco minutos es «acaba de
 * entrar» y una semana es «ronda el vez», y lo que hay en medio es «ha
 * entrado esta semana». Todo esto deja de importar en cuanto el backend
 * manda la lista de conectados.
 */
const SIGNED_IN_WINDOW = 5 * 60_000;
const WEEK = 7 * 24 * 60 * 60_000;

/** Cuánto tarda una etiqueta en envejecer, en ms. */
const TICK_MS = 30_000;

/* ══ LA REGLA ═════════════════════════════════════════════════ */

/**
 * La presencia de un piloto, según lo que se sabe de él.
 *
 * Con el registro de conexiones la respuesta es directa: está dentro o
 * no lo está. Y quien no está dentro no es necesariamente OFFLINE —acaba
 * de irse—, así que mira cuándo se le vio por última vez.
 *
 * Sin el registro se cae a `presenceFrom`, que es la regla que había
 * antes de que el backend mandara quién está conectado: peor, pero
 * honesta, y la que deja el despliegue por partes sin coste.
 */
export function presenceOf(
  pilot: PresenceSubject,
  current: PresenceState,
): Presence {
  const connected = current.online;

  if (connected !== null) {
    return connected.has(pilot.id) ? "online" : awayFrom(pilot.lastSeenAt);
  }

  return presenceFrom(pilot.lastSeenAt);
}

/**
 * La presencia de quien no tiene el chat abierto, por su último inicio
 * de sesión.
 */
function awayFrom(lastSeenAt: number | null): Presence {
  if (lastSeenAt === null) return "offline";

  return Date.now() - lastSeenAt <= RECENTLY_WINDOW ? "recently" : "offline";
}

/**
 * La presencia, DEDUCIDA de cuándo se vio al piloto por última vez.
 *
 * Es la regla de respaldo —ver `presenceOf`— y no la que decide en
 * pantalla: quien la llama ya sabe que no le están diciendo si el
 * piloto tiene la pestaña abierta. Se queda exportada porque es lo único
 * que se puede decir mientras el backend no mande su registro de
 * conexiones.
 */
export function presenceFrom(lastSeenAt: number | null): Presence {
  /* Sin `lastSignInAt` no hay nada que decir, y lo que se dice es que
     no está aquí: un `online` inventado es la clase de mentira que hace
     que alguien espere una respuesta que no va a llegar. */
  if (lastSeenAt === null) return "offline";

  const ago = Date.now() - lastSeenAt;

  if (ago <= SIGNED_IN_WINDOW) return "online";
  if (ago <= WEEK) return "recently";

  return "offline";
}

/**
 * Lo que se escribe por presencia.
 *
 * Las tres se enseñan en mayúsculas porque es la voz de la interfaz del
 * proyecto, y ninguna de las tres es un estado exacto: «ONLINE» es
 * «tiene el chat abierto», «HA ESTADO POR AQUÍ HACE POCO» es «no lo
 * tiene pero acaba de estar» y «OFFLINE» es «no se le ve».
 */
export const PRESENCE_LABEL: Record<Presence, DictKey> = {
  online: "chat.online",
  recently: "presence.recently",
  offline: "presence.offline",
};

/* ══ EL ESTADO ════════════════════════════════════════════════ */

/** Lo que se sabe ahora mismo. Cambia con los conectados y con el tiempo. */
const EMPTY: PresenceState = { online: null, age: 0 };

let online: ReadonlySet<string> | null = null;
let age = 0;
let state: PresenceState = EMPTY;

const listeners = new Set<() => void>();
let clock: ReturnType<typeof setInterval> | undefined;

/**
 * Publica el estado nuevo.
 *
 * El objeto es SIEMPRE nuevo, incluso si lo que hay dentro no ha
 * cambiado: React compara con `Object.is`, y un estado con la misma
 * referencia no repinta. Es la razón por la que esto es una función y
 * no tres asignaciones sueltas.
 */
function publish(): void {
  state = { online, age };

  for (const listener of listeners) listener();
}

/* ── LO QUE ESCRIBE EL SOCKET ───────────────────────────────────
   `lib/chat-socket.ts` es el único que llama aquí, y solo cuando el
   backend manda los frames de presencia. Ninguna pantalla escribe este
   estado: si lo hiciera, dos pantallas podrían tener dos respuestas
   distintas para la misma pregunta. */

/**
 * El backend acaba de mandar la lista entera de quien tiene el chat
 * abierto.
 *
 * Es el único frame que convierte `null` en conjunto: llega tras el
 * `auth`, y a partir de ahí ya se puede responder «no está» en vez de
 * «no lo sé».
 */
export function setOnline(ids: string[]): void {
  online = new Set(ids);
  publish();
}

/**
 * Un piloto ha conectado o ha desconectado.
 *
 * Es un incremento sobre la última lista y no una lista nueva, así que
 * un cambio que llegue después no vuelve a empezar de cero.
 *
 * Y no se aplica sin más: si todavía no ha llegado la lista entera, un
 * incremento no dice nada sobre los demás, y aplicarlo dejaría el
 * conjunto medio lleno respondiendo «OFFLINE» a quien simplemente no ha
 * salido todavía en ningún cambio. Ante la duda se queda el `null`,
 * que es «no lo sé», y sigue contestando la regla de respaldo. Es el
 * mismo criterio de siempre: lo que no se sabe no se afirma.
 */
export function changePresence(userId: string, connected: boolean): void {
  if (online === null) return;

  const next = new Set(online);

  if (connected) {
    next.add(userId);
  } else {
    next.delete(userId);
  }

  online = next;
  publish();
}

/**
 * Se ha perdido la conexión con el backend.
 *
 * No se queda el último conjunto: sin socket no hay quién pueda decir
 * si alguien está, y una fila pintada de OFFLINE con el chat caído es
 * una mentira que se paga confiando en ella. Vuelve a `null`, que es
 * «no lo sé», y la regla de respaldo sigue funcionando sola.
 */
export function forgetPresence(): void {
  if (online === null) return;

  online = null;
  publish();
}

/* ── EL TIEMPO ────────────────────────────────────────────────
   El reloj no existe para nadie más: hace que `age` avance, y con él
   el estado. Se arranca con el primer suscriptor y se para con el
   último, porque un intervalo en una pestaña abierta que no enseña
   presencia es ruido de fondo que no hace nada. */

function startClock(): void {
  if (clock !== undefined) return;

  clock = setInterval(() => {
    age += 1;
    publish();
  }, TICK_MS);
}

function stopClock(): void {
  clearInterval(clock);
  clock = undefined;
}

/* ── LA SUSCRIPCIÓN ─────────────────────────────────────────────
   Los tres son de React y por eso están aquí y no en el componente:
   leer el estado es cosa de quien pinta, escribirlo no lo es de nadie. */

function subscribePresence(onChange: () => void): () => void {
  listeners.add(onChange);
  if (listeners.size === 1) startClock();

  /* Se avisa del estado de este momento, igual que hace `listenStatus`
     del socket: un suscriptor que no se entera hasta el primer cambio
     se queda esperando, y el primero puede tardar. */
  onChange();

  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) stopClock();
  };
}

function readPresence(): PresenceState {
  return state;
}

/** En el servidor no hay presencia, y la pestaña que se pinta la tiene. */
function readPresenceOnServer(): PresenceState {
  return EMPTY;
}

/**
 * La presencia, para quien la pinta.
 *
 * Es un `useSyncExternalStore` y no un estado de React con un efecto
 * detrás, porque lo que se lee vive fuera de React: un módulo con el
 * que hablan el socket y el tiempo. Este hook es el que repinta cuando
 * cambia, y el único punto por el que un componente se entera.
 */
export function usePresence(): PresenceState {
  return useSyncExternalStore(subscribePresence, readPresence, readPresenceOnServer);
}
