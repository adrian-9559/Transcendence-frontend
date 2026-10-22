"use client";

import { ask, BridgeError } from "@/lib/bridge";
import { changePresence, forgetPresence, setOnline } from "@/lib/presence";
import { toMessage, type Message } from "@/lib/social-wire";

/**
 * El WebSocket del chat, y el reconectar que hay que hacer sí o sí.
 *
 * ── POR QUÉ ES UN MÓDULO Y NO UN HOOK ──────────────────────────
 * Porque la conexión no pertenece a ninguna pantalla. Se abre en
 * `/chat`, pero una pasada por `/profile` no debe cerrarla, y volver a
 * `/chat` no debe abrir un segundo socket: `CHAT.md` §4 avisa
 * justamente de eso («evita dos sockets vivos a la vez del mismo
 * usuario»). Un módulo con una conexión detrás sobrevive a los
 * desmontados de React; un hook en `chat.tsx` muere con ellos y deja
 * un temporizador reconectándose detrás de cada visita a la pantalla.
 *
 * ── POR QUÉ RECONECTA CON ESPERA CRECIENTE ──────────────────────
 * Porque el backend se apaga. El plan gratuito de Render apaga el
 * servicio a los 15 minutos sin tráfico y al despertar tarda cerca de
 * un minuto; a eso se le suman reinicios y caídas de red. Sin
 * reconexión el chat «muere en silencio», que es la forma más difícil
 * de detectar de que algo está roto: todo parece funcionar y nada
 * llega.
 *
 * El tope de 30 segundos evita el peor caso —un backend caído que
 * recibe un intento de conexión cada milisegundo— y el reinicio a cero
 * en cada `open` evita el otro: sin él, una conexión que se cae cada
 * minuto acabaría esperando siempre los 30 segundos y nunca volvería a
 * ser inmediata.
 *
 * ── POR QUÉ NO SE MANDA EL TOKEN EN LA URL ─────────────────────
 * El protocolo no lo permite y la razón es buena: la URL acaba en los
 * logs de acceso del servidor. El primer frame es el `auth`, y sin él
 * el gateway cierra a los 5 segundos con el código 4401.
 */

/** Si la conexión se está abriendo, está abierta o se ha parado. */
export type SocketStatus = "connecting" | "open" | "closed";

/**
 * Lo que llega del socket, ya normalizado.
 *
 * Hay un tercer tipo de frame —la presencia de los pilotos— que NO
 * viene por aquí: eso es estado y no un suceso que quien escuche
 * mensajes tenga que oír. Vive en `lib/presence.ts`, y `listenPresence`
 * es su equivalente a `listenChat`.
 */
export type SocketEvent =
  /** Ha entrado un mensaje de otro piloto. */
  | { type: "received"; message: Message }
  /** El servidor ha confirmado un envío. */
  | { type: "confirmed"; to: string; id: string; sentAt: number }
  /** Un fallo del servidor. La conexión sigue abierta. */
  | { type: "error"; code: string };

/**
 * Lo que el `sent` del servidor devuelve de un envío.
 *
 * A propósito NO es un `Message`: el frame es `{ to, id, at }` y no
 * trae ni el texto ni el autor, que ya los tenía quien lo mandó y ya
 * los está pintando. Reconstruir un mensaje con el texto vacío sería
 * inviting a que alguien lo use y se pinte una burbuja en blanco.
 */
export interface Confirmation {
  to: string;
  /** El id del servidor. A partir de aquí, el que manda. */
  id: string;
  sentAt: number;
}

type Frame =
  | { type: "auth"; token: string }
  | { type: "send"; to: string; body: string };

type Waiting = { resolve: (c: Confirmation) => void; reject: (e: Error) => void };

/** Techo de la espera entre reconexiones, en ms. */
const MAX_BACKOFF = 30_000;

/** La primera espera. Se dobla en cada fallo, hasta el techo. */
const FIRST_BACKOFF = 1_000;

/**
 * El cierre `4401` es el del gateway cuando el token no vale o no llegó
 * a tiempo. Reconectar con ESE token otra vez es un bucle: la cookie
 * seguiría caducada y cada intento sería un rechazo más. Se distingue
 * del resto —una caída de red cierra con 1006 y un apagado ordenado con
 * 1001— para no convertir un token caducado en 30 peticiones de 401
 * cada minuto.
 */
const CLOSE_AUTH_REQUIRED = 4401;

const listeners = new Set<(event: SocketEvent) => void>();
const statuses = new Set<(status: SocketStatus) => void>();

/** Los envíos esperando su `sent`, por conversación y en orden. */
const waiting = new Map<string, Waiting[]>();

let socket: WebSocket | null = null;
let status: SocketStatus = "closed";
let retries = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let stopped = false;

function announce(event: SocketEvent): void {
  for (const listener of listeners) listener(event);
}

function announceStatus(next: SocketStatus): void {
  if (status === next) return;

  status = next;

  for (const listener of statuses) listener(next);
}

/**
 * Deja la conexión Y lo que se sabía por ella.
 *
 * Es el final de un token que ya no vale —la cookie ha caducado, el
 * gateway ha cerrado con 4401, o ha mandado un `error` de
 * `UNAUTHORIZED`— y también el del cierre de sesión del piloto. En los
 * cuatro deja de saberse quién está conectado —la lista de presencia
 * vuelve a `null`, que es «no lo sé»—, porque seguir pintando con el
 * último conjunto es afirmar que se sabe algo que ya no se puede mirar.
 */
function stopForGood(): void {
  stopped = true;
  forgetPresence();
  announceStatus("closed");
}

function isOpen(): boolean {
  return socket !== null && socket.readyState === WebSocket.OPEN;
}

/* ══ SUSCRIPCIÓN ══════════════════════════════════════════════ */

/**
 * Escucha el socket. Devuelve la función que deja de escuchar.
 *
 * Abre la conexión la primera vez que alguien se suscribe, así que un
 * módulo que solo importe esto no abre nada por el simple hecho de
 * existir. Devolver la baja es lo que permite que quien pinte se
 * desmonte sin tirar la conexión de los demás.
 */
export function listenChat(onEvent: (event: SocketEvent) => void): () => void {
  listeners.add(onEvent);
  connect();

  return () => {
    listeners.delete(onEvent);
  };
}

/**
 * Escucha los cambios de estado, sin abrir nada.
 *
 * Quien se suscribe recibe el estado de este momento aunque no haya
 * cambiado, porque un indicador que sale en blanco hasta la siguiente
 * transición —y la siguiente transición puede tardar medio minuto— es
 * un indicador roto, no uno que todavía no sabe.
 */
export function listenStatus(onStatus: (next: SocketStatus) => void): () => void {
  statuses.add(onStatus);
  onStatus(status);

  return () => {
    statuses.delete(onStatus);
  };
}

/* ══ LA CONEXIÓN ══════════════════════════════════════════════ */

function connect(): void {
  /* Sin ventana no hay socket, y sin token no hay nada que intentar.
     Comprobar las dos cosas antes de abrir nada es lo que evita un
     temporizador de reconexión funcionando en el servidor, donde no
     hay a quién avisar. */
  if (stopped || typeof window === "undefined" || typeof WebSocket === "undefined") return;

  /* Un socket vivo, o uno que ya está en camino, no se tocan: dos
     sockets del mismo usuario con el mismo token es exactamente el
     caso que `CHAT.md` §4 dice que hay que evitar. */
  if (socket !== null) return;

  announceStatus("connecting");

  void ask<{ token: string; url: string }>("/api/chat/token").then(
    ({ token, url }) => {
      /* Entre el `await` y aquí el componente que abrió esto se ha
         desmontado, o ha entrado otro intento. Comprobar antes de
         escribir evita el segundo socket con el mismo token. */
      if (stopped || socket !== null) return;

      open(url, token);
    },
    (error: unknown) => {
      /* Un 401 significa que la sesión ya no está. Reintentar ahí
         sería golpear el servidor cada 30 segundos con una cookie que
         no va a volver sola: solo un login nuevo la repone, y eso
         recarga la página y vuelve a empezar de cero. */
      if (error instanceof BridgeError && error.status === 401) {
        stopForGood();
        return;
      }

      schedule();
    },
  );
}

function open(url: string, token: string): void {
  const live = new WebSocket(url);

  socket = live;

  live.onopen = () => {
    /* El `auth` es el PRIMER frame y no hay segundo intento: sin él el
       gateway cierra a los 5 segundos con 4401. */
    live.send(JSON.stringify({ type: "auth", token } satisfies Frame));

    /* El backoff vuelve a cero con una conexión buena, no con una que
       se ha limpiado un segundo. Sin esto, un socket que se cae cada
       minuto acabaría esperando siempre el tope, y una caída aislada
       costaría treinta segundos de espera para nada. */
    retries = 0;

    /* El gateway no manda confirmación del `auth`: el silencio ES la
       confirmación. De ahí que el estado se declare abierto aquí y no
       al recibir nada —esperar un frame que no existe dejaría la
       pantalla diciendo «conectando» para siempre. */
    announceStatus("open");
  };

  live.onmessage = (event) => {
    if (typeof event.data !== "string") return;

    let frame: unknown;

    try {
      frame = JSON.parse(event.data);
    } catch {
      // Un frame que no es JSON no es un frame del protocolo: se ignora.
      return;
    }

    receive(frame);
  };

  live.onclose = (event) => {
    /* El `onclose` es el único sitio donde se suelta el socket. Dejarlo
       puesto haría que la siguiente reconexión encontrara uno «vivo» y
       se quedara sin volver a abrirse nunca. */
    if (socket === live) socket = null;

    rejectAll();

    if (event.code === CLOSE_AUTH_REQUIRED) {
      stopForGood();
      return;
    }

    schedule();
  };

  /* El error no se gestiona: la especificación garantiza un `close`
     detrás, y el `onclose` de arriba ya sabe qué hacer con él. */
  live.onerror = () => {
    // Deliberadamente vacío.
  };
}

/** Espera un poco y lo vuelve a intentar. */
function schedule(): void {
  if (stopped) return;

  const wait = Math.min(FIRST_BACKOFF * 2 ** retries, MAX_BACKOFF);
  retries += 1;

  announceStatus("connecting");

  clearTimeout(timer);
  timer = setTimeout(connect, wait);
}

/* ══ LO QUE LLEGA ═════════════════════════════════════════════ */

function receive(frame: unknown): void {
  if (typeof frame !== "object" || frame === null) return;

  const value = frame as Record<string, unknown>;

  if (value.type === "message") {
    const message = toMessage(value);

    if (message) announce({ type: "received", message });

    return;
  }

  if (value.type === "sent") {
    const to = typeof value.to === "string" ? value.to : null;

    if (!to) return;

    const queue = waiting.get(to);
    const next = queue?.shift();

    if (queue && queue.length === 0) waiting.delete(to);

    next?.resolve({
      to,
      id: String(value.id ?? ""),
      sentAt: Date.parse(String(value.at ?? "")) || 0,
    });

    return;
  }

  if (value.type === "error") {
    handleError(typeof value.code === "string" ? value.code : "INTERNAL_ERROR");
    return;
  }

  /* ── los frames de presencia ────────────────────────────────
     No pasan por `announce`, que es para quienes oyen mensajes: los
     suscriptores de `listenChat` ignoran cualquier tipo que no sea
     `received`, y meterles dos tipos más sería dos ramas muertas en
     cada pantalla. Lo que estos frames traen es ESTADO —quién tiene
     el chat abierto— y el único sitio donde vive es `lib/presence.ts`,
     que es quien sabe qué hacer con él.

     Son dos y los dos hacen falta. El primero, `presence`, llega
     tras el `auth` con la lista entera: es lo que convierte «no sé
     quién está» en «esto es todo» y no hay que esperar a que alguien
     se mueva. El segundo, `presence_changed`, es el movimiento —una
     entrada, una salida— y es el que hace que el punto de un piloto
     que abre la pestaña se encienda sin recargar. Un frame malformado
     se ignora: no es un error que haya que enseñar a nadie, y no
     arrastrarlo es lo que hace que una versión vieja del backend no
     rompa nada —simplemente no llega ninguno de los dos. */
  if (value.type === "presence") {
    if (Array.isArray(value.online)) {
      setOnline(
        value.online.filter((id): id is string => typeof id === "string"),
      );
    }

    return;
  }

  if (value.type === "presence_changed") {
    const userId = typeof value.userId === "string" ? value.userId : null;
    const connected = typeof value.online === "boolean" ? value.online : null;

    if (userId !== null && connected !== null) {
      changePresence(userId, connected);
    }
  }
}

/**
 * Un frame de error no dice de qué conversación es.
 *
 * El protocolo manda `{ type, code }` y nada más, así que no se puede
 * señalar el envío exacto que lo provocó. Se deshace el más antiguo que
 * sigue esperando, que es la mejor suposición posible: el servidor
 * procesa los frames en orden, así que el error corresponde al que
 * llevaba más tiempo en la cola.
 *
 * Y se deshace en vez de reintentarse porque ninguno de estos errores
 * significa «el mensaje se guardó y no me enteré». `NOT_FRIENDS` y
 * `INTERNAL_ERROR` son, según `CHAT.md` §3, casos en los que no se
 * guardó nada. Dejarlo esperando convertiría un mensaje que nunca
 * salió en un «ENVIANDO» que no termina nunca.
 */
function handleError(code: string): void {
  if (code === "UNAUTHORIZED") {
    /* El token ha dejado de valer dentro de una conexión que ya lo
       tenía: además de avisar, se para de reconectar, porque la
       cookie sigue caducada y no hay nada que esperar. */
    stopForGood();
    rejectAll();
  }

  announce({ type: "error", code });
  rejectOldest(code);
}

/** El envío más antiguo sin confirmar es el que ha fallado. */
function rejectOldest(code: string): void {
  for (const [to, queue] of waiting) {
    const oldest = queue.shift();

    if (queue.length === 0) waiting.delete(to);

    oldest?.reject(new Error(`CHAT_${code}`));

    return;
  }
}

/* ══ ENVIAR ════════════════════════════════════════════════════ */

/**
 * Manda un mensaje y espera a que el servidor lo confirme.
 *
 * Se rechaza —en vez de devolver un mensaje vacío— cuando no hay
 * conexión. Quien llama ya ha pintado su copia optimista, así que lo
 * que le hace falta a un rechazo es poder marcar esa copia como
 * fallida, y eso es una decisión de quien la pintó, no de este
 * módulo.
 */
export function sendOverSocket(to: string, body: string): Promise<Confirmation> {
  return new Promise<Confirmation>((resolve, reject) => {
    if (!isOpen()) {
      reject(new Error("SOCKET_CLOSED"));
      return;
    }

    const queue = waiting.get(to) ?? [];
    queue.push({ resolve, reject });
    waiting.set(to, queue);

    try {
      socket!.send(JSON.stringify({ type: "send", to, body } satisfies Frame));
    } catch (error) {
      reject(error instanceof Error ? error : new Error("SEND_FAILED"));
    }
  });
}

/** Deshace lo que esperaba confirmación y ya no la va a tener. */
function rejectAll(): void {
  for (const queue of waiting.values()) {
    for (const entry of queue) entry.reject(new Error("SOCKET_CLOSED"));
  }

  waiting.clear();
}

/**
 * Cierra la conexión y deja de reconectar.
 *
 * La usa el cierre de sesión. No es lo normal —el módulo se queda
 * abierto a propósito entre pantallas—, pero sin esto un logout
 * dejaría un socket reconectando con un token que ya no vale, y eso
 * son 401s cada 30 segundos hasta que se recargue la página.
 */
export function stopChat(): void {
  clearTimeout(timer);
  rejectAll();
  socket?.close();
  socket = null;
  stopForGood();
}