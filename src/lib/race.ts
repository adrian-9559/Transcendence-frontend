"use client";

import { useEffect, useState } from "react";
import { achievements as ACHIEVEMENT_CATALOG } from "@/data/achievements";

/**
 * El WebSocket de la carrera multijugador (RACE), y la sala detrás.
 *
 * Mismo espíritu que `chat-socket.ts`: un módulo con la conexión y el
 * estado por detrás, que las pantallas escuchan con `useRace` en vez
 * de cargar en su hook —el socket sobrevive a los re-renders a 4 Hz
 * del rival y no se recrea con cada pintada del chip—.
 *
 * ── POR QUÉ CONECTA EN DEMANDA ──────────────────────────────
 * A diferencia del chat —que se abre al suscribirse porque cualquier
 * pantalla necesita la presencia— la carrera solo existe mientras se
 * juega: la conexión se abre con la primera acción del jugador
 * (CREAR SALA, UNIRSE, ALEATORIO) y se cierra con `leaveRace` (salir
 * de la pantalla o REMATCH). Así no hay un socket autenticado
 * girando el ping cada 25 s en el menú de modos.
 *
 * ── POR QUÉ EL TOKEN LO DA UNA RUTA DE NEXT ────────────────
 * `GET /api/race/token` vive en el Route Handler de Next, no en el
 * backend: la cookie de sesión es del dominio de la web y, en
 * producción (Vercel → Render), un fetch directo al backend no la
 * lleva —`SameSite=Lax` no manda cookies cross-site— así que el
 * token saldría siempre401. Pidiéndolo en el mismo origen, la cookie
 * viaja y es el servidor quien se lo manda al backend. La respuesta
 * es `{ token, url }`: la URL del socket (`http`→`ws`) también sale
 * de ahí, igual que `chatSocketUrl` en el chat; si algún día no
 * llegara, se recalcula localmente como respaldo. La respuesta va
 * envuelta en el sobre `{data}` del puente y se desenvuelve aquí.
 *
 * ── SIN CUENTA, COMO INVITADO ──────────────────────────────
 * Sin sesión la ruta responde `{ guest: true, url }` y este módulo
 * juega con una identidad efímera por pestaña (`sessionStorage`):
 * un id y el nombre que el menú deja escribir. El servidor la crea
 * con prefijo `guest:` y la sala no persiste nada. Ver
 * `docs/MULTIPLAYER.md` §3.
 *
 * ── POR QUÉ HAY REINTENTO Y PING ───────────────────────────
 * El backend duerme en Render y la red se cae: sin reconexión la
 * sala «moriría en silencio», que es la forma más difícil de
 * detectar de que algo va mal. El ping cada 25 s mantiene viva la
 * conexión del lado del cliente; la inactividad la juzga el
 * servidor (§2 del spec).
 */

/* ══ PROTOCOLO (§4 del spec) ═══════════════════════════════════ */

/** Fase de la carrera: del menú al resultado. */
export type RacePhase =
  | "idle"
  | "creating"
  | "joining"
  | "queueing"
  | "lobby"
  | "racing"
  | "ended";

/** Estado de vuelo en los frames `progress`/`rival` (inglés en el protocolo). */
export type FlightState = "flying" | "landed" | "crashed";

/**
 * El estado en español para el chip web: VOLANDO/ATERRIZADO/
 * EXPLOTADO. El socket relaya el enum en inglés y Unity también lo
 * traduce por su cuenta (`RivalIndicator`); aquí se traduce solo
 * para el chip.
 */
export const FLIGHT_LABELS: Record<FlightState, string> = {
  flying: "VOLANDO",
  landed: "ATERRIZADO",
  crashed: "EXPLOTADO",
};

/** Un piloto de la carrera (yo o el rival). */
export type RacePlayer = {
  id: string;
  name: string;
  /** Lo que `PilotMark` sabe pintar; se normaliza allí, no aquí. */
  avatar: unknown;
  avatarUrl: string | null;
  /** Sin cuenta: identidad efímera de esta pestaña. */
  guest?: boolean;
};

/** Última lectura del rival, tal y como la relaya el servidor. */
export type RivalInfo = {
  landings: number;
  x: number;
  y: number;
  state: FlightState;
  /** Motor encendido ahora: la turbina rival se despliega. */
  thrust?: boolean;
  /** Inclinación del rival humano en grados. */
  angle?: number;
  /** Piloto emisor (el espectador recibe a los dos). */
  playerId?: string;
};

/** `ended`: quién ganó y por qué. */
export type RaceResult = {
  result: "win" | "lose" | "draw";
  reason: string;
  /** Logros desbloqueados con esta carrera (cuentas reales). */
  unlocked?: { code: string; tier: number; title: string }[];
};

/** Todo lo que la pantalla necesita ver de la carrera. */
export type RaceSnapshot = {
  phase: RacePhase;
  /** El token o el socket siguen abriéndose. */
  connecting: boolean;
  code: string | null;
  seed: number | null;
  you: RacePlayer | null;
  opponent: RacePlayer | null;
  rival: RivalInfo | null;
  result: RaceResult | null;
  /** Último `error` del servidor (código) o de la sesión. */
  error: string | null;
  /** Pilotos esperando en la cola aleatoria (presencia del servidor). */
  queueWaiting: number;
  /** Pilotos distintos con la carrera abierta (presencia). */
  queueOnline: number;
  /**true cuando este cliente mira como espectador (sin plaza). */
  spectating: boolean;
  /** El rival de la carrera terminada quiere revancha ahora mismo. */
  rematchOffer: boolean;
  /** Ambos pilotos listos y carrera en marcha (handshake `go`). */
  go: boolean;
  /** Cómo autenticó ESTA conexión (una fuente para guardas guest). */
  authKind: "token" | "guest" | null;
};

/* ── Frames ────────────────────────────────────────────────── */

/** La acción con la que se entra a una sala: lo que se reenvía si la conexión se cae. */
type EntryFrame =
  | { t: "create" }
  | { t: "join"; code: string }
  | { t: "queue" }
  | { t: "spectate"; code: string };

type OutFrame =
  /* El PRIMER frame, con el mismo formato que el chat (`{type:"auth"}`):
     con cuenta lleva el token; sin cuenta, la identidad invitada. */
  | { type: "auth"; token: string }
  | { type: "auth"; guest: { id: string; name: string } }
  | EntryFrame
  | {
      t: "progress";
      landings: number;
      x: number;
      y: number;
      state: FlightState;
      thrust?: boolean;
      angle?: number;
    }
  | { t: "ready" }
  | { t: "leave" }
  | { t: "rematch" }
  | { t: "landed" }
  | { t: "crash" }
  | { t: "ping" };

const IDLE: RaceSnapshot = {
  phase: "idle",
  connecting: false,
  code: null,
  seed: null,
  you: null,
  opponent: null,
  rival: null,
  result: null,
  error: null,
  queueWaiting: 0,
  queueOnline: 0,
  spectating: false,
  rematchOffer: false,
  go: false,
  authKind: null,
};

/* ── Reglas de la conexión ─────────────────────────────────── */

const PING_MS = 5_000;
const FIRST_BACKOFF = 1_000;
const MAX_BACKOFF = 30_000;
/** El cierre con el que el gateway avisa de que el token ya no vale. */
const CLOSE_AUTH_REQUIRED = 4401;
/** Cuántos `landed`/`crash` se guardan a la espera de reconectar. */
const MAX_PENDING = 4;

/* ══ ESTADO DEL MÓDULO ════════════════════════════════════════ */

const listeners = new Set<(snapshot: RaceSnapshot) => void>();

let snapshot: RaceSnapshot = IDLE;
let socket: WebSocket | null = null;
/** Sin `leaveRace` no se abre nada; con él se deja de reconectar. */
let stopped = true;
let retries = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let pingTimer: ReturnType<typeof setInterval> | undefined;
/** La acción de entrada, para reenviarla si la conexión se cae. */
let intent: EntryFrame | null = null;
/** Finales de carrera que aún no han podido salir. */
let pending: OutFrame[] = [];
/** Hay un `fetchToken` en vuelo (dos `connect` no deben solaparse). */
let connectingFlight = false;
/** Fallos de token consecutivos (superficie tras varios intentos). */
let tokenFailures = 0;

function announce(): void {
  for (const listener of listeners) listener(snapshot);
}

function patch(next: Partial<RaceSnapshot>): void {
  snapshot = { ...snapshot, ...next };
  announce();
}

function isOpen(): boolean {
  return socket !== null && socket.readyState === WebSocket.OPEN;
}

function send(frame: OutFrame): boolean {
  if (!isOpen()) return false;

  try {
    socket!.send(JSON.stringify(frame));
    return true;
  } catch {
    // El `onclose` llegará detrás y se encarga del resto.
    return false;
  }
}

/** `true` si la fase es de «todavía no hay carrera empezada». */
function entryPhase(phase: RacePhase): boolean {
  return (
    phase === "creating" ||
    phase === "joining" ||
    phase === "queueing" ||
    phase === "lobby"
  );
}

/* ── La URL del backend, en el navegador ─────────────────────
   `apiBase` de `api-client.ts` es de servidor por decisión del
   módulo (sus importadores son de servidor), así que la traducción
   se repite aquí en cinco líneas en vez de arrastrar aquello a un
   bundle de navegador. */

function apiBase(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

  if (!url) throw new Error("NEXT_PUBLIC_API_URL_MISSING");

  return url;
}

function raceSocketUrl(): string {
  const scheme = apiBase().replace(/^http/i, (match) =>
    match === "https" ? "wss" : "ws",
  );

  return `${scheme}/api/race`;
}

/** Un fallo pidiendo el token, con su status (para leer el 401). */
class TokenError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`RACE_TOKEN_${status}`);
    this.name = "TokenError";
    this.status = status;
  }
}

/* ── Identidad invitada (sin cuenta) ──────────────────────────
   Un id por pestaña (sessionStorage, sobrevive a recargas pero no
   se comparte entre pestañas: cada una es un piloto) y un nombre
   visible que el menú deja escribir. Sin sesión, la carrera monta
   con esto y el servidor crea la sesión al emparejar. */

const GUEST_NAME_KEY = "ll.race.guestName";
/** El id vive solo en memoria de esta carga de página: duplicar la
 * pestaña (sessionStorage clonado) ya no comparte piloto. */
let guestIdInMemory: string | null = null;
/** Qué auth usó la última conexión: con eso se decide si al cerrar la
 * carrera se apuntan los logros locales del invitado. */
let authKind: "token" | "guest" = "token";
/** Aterrizajes limpios de esta carrera (para las stats del invitado). */
let cleanLandingsThisRace = 0;

function storageGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento: la identidad vivirá solo en memoria vía el id volátil de abajo.
  }
}

/** Guarda el nombre con el que el invitado quiere aparecer en el lobby. */
export function setRaceGuestName(name: string): void {
  storageSet(GUEST_NAME_KEY, name.trim().slice(0, 24));
}

/** Nombre de invitado guardado en esta pestaña ("" si aún no hay). */
export function getRaceGuestName(): string {
  return storageGet(GUEST_NAME_KEY) ?? "";
}

function guestIdentity(): { id: string; name: string } {
  if (!guestIdInMemory) {
    guestIdInMemory =
      typeof globalThis.crypto?.randomUUID === "function"
        ? globalThis.crypto.randomUUID()
        : `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  }
  const id = guestIdInMemory;

  const stored = storageGet(GUEST_NAME_KEY)?.trim();
  const name =
    stored && stored.length > 0
      ? stored.slice(0, 24)
      : `PILOTO-${id.slice(0, 4).toUpperCase()}`;

  return { id, name };
}

/* ── Logros locales del invitado ──────────────────────────────
   Sin cuenta el servidor no apunta nada, pero la pestaña sí puede:
   contadores en localStorage (sobreviven entre sesiones de este
   navegador) y desbloqueos calculados contra el catálogo local.
   No salen de aquí: son feedback en el overlay y en /achievements
   para invitados, nunca progreso de cuenta. */
export interface GuestRaceStats {
  played: number;
  wins: number;
  draws: number;
  cleanLandings: number;
}

const GUEST_STATS_KEY = "ll.guest.raceStats";

/** Contadores de carrera del invitado en este navegador (a cero si no hay). */
export function getGuestRaceStats(): GuestRaceStats {
  try {
    const raw = window.localStorage.getItem(GUEST_STATS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<GuestRaceStats>) : null;
    const num = (v: unknown) =>
      typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.trunc(v) : 0;
    return {
      played: num(parsed?.played),
      wins: num(parsed?.wins),
      draws: num(parsed?.draws),
      cleanLandings: num(parsed?.cleanLandings),
    };
  } catch {
    return { played: 0, wins: 0, draws: 0, cleanLandings: 0 };
  }
}

function saveGuestRaceStats(stats: GuestRaceStats): boolean {
  try {
    window.localStorage.setItem(GUEST_STATS_KEY, JSON.stringify(stats));
    return true;
  } catch {
    // Sin almacenamiento: no se anuncian logros que no han persistido.
    return false;
  }
}

/**
 * Apunta el fin de la carrera en las stats del invitado y devuelve lo
 * desbloqueado con ella (contra el catálogo local). Lo llama el
 * receptor de `ended` solo cuando la auth fue de invitado.
 */
function applyGuestRaceResult(result: "win" | "lose" | "draw"): {
  code: string;
  tier: number;
  title: string;
}[] {
  const before = getGuestRaceStats();
  const after: GuestRaceStats = {
    played: before.played + 1,
    wins: before.wins + (result === "win" ? 1 : 0),
    draws: before.draws + (result === "draw" ? 1 : 0),
    cleanLandings: before.cleanLandings + cleanLandingsThisRace,
  };
  cleanLandingsThisRace = 0;
  if (!saveGuestRaceStats(after)) return [];

  const byMetric: Record<string, number> = {
    racePlayed: after.played,
    raceWins: after.wins,
    raceDraws: after.draws,
    raceCleanLandings: after.cleanLandings,
  };
  const beforeByMetric: Record<string, number> = {
    racePlayed: before.played,
    raceWins: before.wins,
    raceDraws: before.draws,
    raceCleanLandings: before.cleanLandings,
  };
  const unlocked: { code: string; tier: number; title: string }[] = [];
  for (const entry of ACHIEVEMENT_CATALOG) {
    const next = byMetric[entry.metric];
    const prev = beforeByMetric[entry.metric];
    if (next === undefined || prev === undefined) continue;
    const tierOf = (v: number) => entry.tiers.filter((t) => v >= t).length;
    if (tierOf(next) > tierOf(prev)) {
      unlocked.push({ code: entry.code, tier: tierOf(next), title: entry.title });
    }
  }
  return unlocked;
}

/** El frame de auth listo para mandar, y adónde conectar. */
type RaceAuth =
  | { frame: { type: "auth"; token: string }; url: string }
  | { frame: { type: "auth"; guest: { id: string; name: string } }; url: string };

/** `GET /api/race/token` (mismo origen) → `{ token, url }` o `{ guest, url }`. */
async function fetchToken(): Promise<RaceAuth> {
  let response: Response;

  try {
    response = await fetch("/api/race/token", {
      cache: "no-store",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
  } catch {
    // Red caída o backend dormido: se reintenta con backoff.
    throw new TokenError(0);
  }

  /* Sin sesión (ruta antigua que aún responde 401): a jugar como invitado. */
  if (response.status === 401) {
    authKind = "guest";
    return { frame: { type: "auth", guest: guestIdentity() }, url: raceSocketUrl() };
  }

  if (!response.ok) throw new TokenError(response.status);

  let body: unknown;

  try {
    body = await response.json();
  } catch {
    throw new TokenError(502);
  }

  const root = body as {
    token?: unknown;
    guest?: unknown;
    url?: unknown;
    data?: { token?: unknown; guest?: unknown; url?: unknown };
  };
  /* El puente `ok()` envuelve en `{ ok, data }`: se lee de ahí si viene. */
  const value = root?.data ?? root;

  /* La URL la manda el servidor; si no llega, se recalcula aquí. */
  const url =
    typeof value.url === "string" && value.url.length > 0
      ? value.url
      : raceSocketUrl();

  /* Sin cuenta: la ruta lo dice y jugamos con la identidad invitada. */
  if (value.guest === true) {
    authKind = "guest";
    return { frame: { type: "auth", guest: guestIdentity() }, url };
  }

  const token = typeof value?.token === "string" ? value.token : null;

  if (!token) throw new TokenError(502);

  authKind = "token";
  return { frame: { type: "auth", token }, url };
}

function connect(): void {
  /* Sin ventana no hay socket, y sin acción del jugador no hay nada
     que intentar: `stopped` es también lo que hace que `leaveRace`
     pare la reconexión de golpe. */
  if (
    stopped ||
    typeof window === "undefined" ||
    typeof WebSocket === "undefined"
  )
    return;

  if (socket !== null || connectingFlight) return;

  connectingFlight = true;
  patch({ connecting: true });

  void fetchToken().then(
    ({ frame, url }) => {
      connectingFlight = false;
      /* Entre el `await` y aquí la sala puede haberse cerrado. */
      if (stopped || socket !== null) return;

      tokenFailures = 0;
      open(frame, url);
    },
    (error: unknown) => {
      connectingFlight = false;
      if (stopped) return;

      if (error instanceof TokenError && error.status === 401) {
        /* Sesión fuera: reconectar con la misma cookie sería un
           bucle de 401s hasta que alguien entre de nuevo. */
        stopped = true;
        patch({
          connecting: false,
          error: "UNAUTHORIZED",
          ...(entryPhase(snapshot.phase)
            ? { phase: "idle" as RacePhase }
            : {}),
        });
        return;
      }

      // Backend caído/rechazando: tras varios intentos se surfacea el
      // error en vez de girar en "CONECTANDO…" para siempre.
      tokenFailures += 1;
      if (tokenFailures >= 5) {
        stopped = true;
        patch({
          connecting: false,
          error: "server-error",
          ...(entryPhase(snapshot.phase)
            ? { phase: "idle" as RacePhase, spectating: false }
            : {}),
        });
        return;
      }

      schedule();
    },
  );
}

function open(
  authFrame: { type: "auth"; token: string } | { type: "auth"; guest: { id: string; name: string } },
  url: string,
): void {
  let live: WebSocket;

  try {
    live = new WebSocket(url);
  } catch {
    schedule();
    return;
  }

  socket = live;
  const liveAuthKind = "token" in authFrame ? "token" : "guest";

  live.onopen = () => {
    if (socket !== live) return;
    /* El auth es el PRIMER frame, igual que en el chat: sin él el
       gateway cierra a los pocos segundos con 4401. */
    try {
      live.send(JSON.stringify(authFrame satisfies OutFrame));
    } catch {
      // El `onclose` de abajo se encarga.
    }

    /* El backoff solo se resetea con frames útiles (ver `receive`):
       un acepta-y-cierra sin frames no debe reconectar cada 1 s. */
    patch({
      connecting: false,
      authKind: liveAuthKind,
    });

    /* Lo que el jugador estaba haciendo cuando se cayó la conexión:
       la acción de entrada se reenvía, la telemetría no (llega sola
       con la siguiente lectura). */
    if (intent) send(intent);

    const queued = pending;
    pending = [];
    for (const frame of queued) {
      if (!send(frame)) pending.push(frame);
    }

    startPing();
  };

  live.onmessage = (event) => {
    if (socket !== live) return;
    if (typeof event.data !== "string") return;

    let frame: unknown;

    try {
      frame = JSON.parse(event.data);
    } catch {
      // Un frame que no es JSON no es del protocolo: se ignora.
      return;
    }

    receive(frame);
  };

  live.onclose = (event) => {
    /* Un cierre viejo no apaga al socket nuevo (ping ni reconexión). */
    if (socket !== live) return;
    socket = null;

    stopPing();

    if (stopped) return;

    if (event.code === CLOSE_AUTH_REQUIRED) {
      if (snapshot.phase === "racing") {
        stopped = true;
        /* Carrera fantasma evitada: fin visible, no vuelo sin árbitro. */
        patch({
          connecting: false,
          error: "UNAUTHORIZED",
          queueOnline: 0,
          queueWaiting: 0,
          phase: "ended",
          result: { result: "draw", reason: "disconnect", unlocked: [] },
        });
      } else {
        patch({
          connecting: false,
          error: "UNAUTHORIZED",
          queueOnline: 0,
          queueWaiting: 0,
        });
        // Invitado fuera de carrera: el 4401 suele ser la carrera entre
        // el socket viejo aún sin procesar y la nueva auth (duplicado
        // rechazado). Reintentar con backoff en vez de morir aquí; con
        // token sí es sesión fuera de verdad y se para.
        if (liveAuthKind === "guest") schedule();
        else stopped = true;
      }
      return;
    }

    schedule();
  };

  /* El error no se gestiona: la especificación garantiza un `close`
     detrás, y el de arriba ya sabe qué hacer con él. */
  live.onerror = () => {
    // Deliberadamente vacío.
  };
}

/** Espera un poco y lo vuelve a intentar (como el chat: creciente y con techo). */
function schedule(): void {
  if (stopped) return;

  const wait = Math.min(FIRST_BACKOFF * 2 ** retries, MAX_BACKOFF);
  retries += 1;

  patch({ connecting: true });

  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connect, wait);
}

function startPing(): void {
  stopPing();
  pingTimer = setInterval(() => {
    send({ t: "ping" });
  }, PING_MS);
}

function stopPing(): void {
  if (pingTimer !== undefined) {
    clearInterval(pingTimer);
    pingTimer = undefined;
  }
}

/* ══ LO QUE LLEGA ═════════════════════════════════════════════ */

function receive(frame: unknown): void {
  if (typeof frame !== "object" || frame === null) return;

  const value = frame as Record<string, unknown>;

  switch (value.t) {
    case "created": {
      const code = typeof value.code === "string" ? value.code : null;
      if (!code) return;

      retries = 0;
      patch({
        phase: "lobby",
        code,
        error: null,
        seed: null,
        rival: null,
        result: null,
      });
      return;
    }

    case "joined": {
      /* Llega a los dos: para el que entra trae al anfitrión, para
         el anfitrión al que acaba de entrar (o al revés, según el
         servidor; por eso se interpreta como «el otro»). */
      const code = typeof value.code === "string" ? value.code : null;
      const opponent = toPlayer(value.opponent);

      retries = 0;
      patch({
        phase: "lobby",
        ...(code !== null ? { code } : {}),
        ...(opponent !== null ? { opponent } : {}),
        error: null,
        seed: null,
        rival: null,
        result: null,
      });
      return;
    }

    case "queued":
      retries = 0;
      patch({ phase: "queueing", error: null });
      return;

    case "start": {
      const seed = toSeed(value.seed);
      if (seed === null) return;

      retries = 0;
      // Idempotente ante un segundo `start` de la misma carrera (otro
      // socket solapado): no resetea contadores ni progreso rival.
      const sameRace = snapshot.phase === "racing" && snapshot.seed === seed;
      if (!sameRace) cleanLandingsThisRace = 0;
      patch({
        phase: "racing",
        seed,
        code:
          typeof value.code === "string" && value.code
            ? value.code
            : snapshot.code,
        you: toPlayer(value.you) ?? snapshot.you,
        opponent: toPlayer(value.opponent) ?? snapshot.opponent,
        error: null,
        result: sameRace ? snapshot.result : null,
        rival: sameRace ? snapshot.rival : null,
        go: sameRace ? snapshot.go : false,
        rematchOffer: sameRace ? snapshot.rematchOffer : false,
      });
      intent = null;
      return;
    }

    case "go":
      retries = 0;
      patch({ go: true, error: null });
      return;

    case "rematch-offer":
      /* Solo pinta como botón en la pantalla de fin; en otro estado
         el start que siga detrás manda. */
      if (snapshot.phase === "ended") patch({ rematchOffer: true });
      return;

    case "rival": {
      if (
        typeof value.x !== "number" ||
        !Number.isFinite(value.x) ||
        typeof value.y !== "number" ||
        !Number.isFinite(value.y)
      ) {
        return;
      }
      const playerId =
        typeof value.playerId === "string" ? value.playerId : undefined;
      // Espectador: se queda con el primer piloto recibido; el otro
      // no pisa su chip alternando piloto en cada frame.
      if (
        snapshot.spectating &&
        snapshot.rival?.playerId &&
        playerId &&
        playerId !== snapshot.rival.playerId
      ) {
        return;
      }
      retries = 0;
      patch({
        rival: {
          landings: int(value.landings, 0),
          x: value.x,
          y: value.y,
          state: toFlight(value.state),
          thrust:
            typeof value.thrust === "boolean" ? value.thrust : undefined,
          angle:
            typeof value.angle === "number" && Number.isFinite(value.angle)
              ? value.angle
              : undefined,
          playerId,
        },
      });
      return;
    }

    case "ended": {
      const result =
        value.result === "win" || value.result === "lose" || value.result === "draw"
          ? value.result
          : null;
      if (result === null) return;
      // Duplicado (otro socket solapado): solo la transición racing→ended
      // aplica stats/logros locales.
      if (snapshot.phase !== "racing") return;

      retries = 0;
      const isGuest =
        snapshot.authKind !== null
          ? snapshot.authKind === "guest"
          : authKind === "guest";
      /* Invitado: el servidor no apunta nada; los logros de esta
         carrera se calculan y guardan en local (feedback en el overlay). */
      const localUnlocked =
        isGuest && !snapshot.spectating
          ? applyGuestRaceResult(result)
          : [];
      const serverUnlocked = (Array.isArray(value.unlocked) ? value.unlocked : [])
            .filter(
              (u): u is { code: string; tier: number; title: string } =>
                typeof u === "object" &&
                u !== null &&
                typeof (u as { code?: unknown }).code === "string" &&
                typeof (u as { title?: unknown }).title === "string",
            )
            .map((u) => ({
              code: u.code,
              title: u.title,
              tier: typeof u.tier === "number" ? u.tier : 1,
            }));

      patch({
        phase: "ended",
        rematchOffer: false,
        result: {
          result,
          reason: typeof value.reason === "string" ? value.reason : "",
          unlocked: [...serverUnlocked, ...localUnlocked],
        },
      });
      intent = null;
      return;
    }

    case "error": {
      const code = typeof value.code === "string" ? value.code : "INTERNAL_ERROR";

      /* Replay contra un asiento ya creado: cerrar el socket libera la
         plaza en el servidor y el siguiente intento nace limpio. */
      if (code === "already-in-room" && entryPhase(snapshot.phase)) {
        intent = null;
        releaseSeat();
        patch({
          phase: "idle",
          error: code,
          connecting: false,
          spectating: false,
          code: null,
          seed: null,
          you: null,
          opponent: null,
          rival: null,
          result: null,
          go: false,
          authKind: null,
        });
        return;
      }

      /* Sin asiento en plena carrera (desconexión/reinicio del
         servidor): fin visible en vez de carrera fantasma. */
      if (
        snapshot.phase === "racing" &&
        (code === "not-in-room" || code === "rival-left")
      ) {
        intent = null;
        patch({
          phase: "ended",
          error: code,
          result: { result: "draw", reason: "disconnect", unlocked: [] },
        });
        return;
      }

      if (snapshot.spectating && code === "rival-left") {
        intent = null;
        patch({
          phase: "idle",
          error: code,
          connecting: false,
          spectating: false,
          code: null,
          seed: null,
          you: null,
          opponent: null,
          rival: null,
          result: null,
          go: false,
        });
        return;
      }

      const back = entryPhase(snapshot.phase);

      if (back) intent = null;

      patch({
        error: code,
        ...(back
          ? {
              phase: "idle" as RacePhase,
              spectating: false,
              code: null,
              seed: null,
              you: null,
              opponent: null,
              rival: null,
              result: null,
              go: false,
            }
          : {}),
      });
      return;
    }

    case "queue-status":
      retries = 0;
      patch({
        queueWaiting: int(value.waiting, snapshot.queueWaiting),
        queueOnline: int(value.online, snapshot.queueOnline),
      });
      return;

    case "pong":
      return;

    default:
      // Frame de una versión vieja o desconocido: se ignora.
      return;
  }
}

/* ── Normalización: lo que llega de fuera se comprueba aquí ── */

function int(value: unknown, fallback: number): number {
  return Number.isInteger(value) ? (value as number) : fallback;
}

/** El seed del `start`: número o dígitos en string; el resto, `null`. */
function toSeed(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }

  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return Number(value);
  }

  return null;
}

function toFlight(value: unknown): FlightState {
  return value === "landed" || value === "crashed" ? value : "flying";
}

function toPlayer(value: unknown): RacePlayer | null {
  if (typeof value !== "object" || value === null) return null;

  const raw = value as Record<string, unknown>;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name : "PILOT";

  return {
    id: typeof raw.id === "string" ? raw.id : "",
    name,
    avatar: raw.avatar ?? null,
    avatarUrl: typeof raw.avatarUrl === "string" ? raw.avatarUrl : null,
    guest: raw.guest === true,
  };
}

/* ══ ACCIONES ════════════════════════════════════════════════ */

function startEntry(frame: EntryFrame): void {
  stopped = false;
  retries = 0;
  clearTimeout(reconnectTimer);
  intent = frame;
  pending = [];

  patch({
    phase:
      frame.t === "create"
        ? "creating"
        : frame.t === "join" || frame.t === "spectate"
          ? "joining"
          : "queueing",
    spectating: frame.t === "spectate",
    code: frame.t === "join" || frame.t === "spectate" ? frame.code : null,
    seed: null,
    you: null,
    opponent: null,
    rival: null,
    result: null,
    error: null,
    go: false,
  });

  /* Si el socket ya está abierto, la acción sale ya; si no, sale
     en cuanto lo esté (o con la reconexión, si esta va en camino). */
  if (!send(frame)) connect();
}

/** CREAR SALA: el servidor contesta `created` con el código. */
export function createRace(): void {
  startEntry({ t: "create" });
}

/** UNIRSE con código. Se recorta y normaliza aquí: el código es alfanumérico de 6. */
export function joinRace(code: string): void {
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

  if (!normalized) return;

  startEntry({ t: "join", code: normalized });
}

/** ALEATORIO: el servidor contesta `queued` y empareja. */
export function queueRace(): void {
  startEntry({ t: "queue" });
}

/** ESPECTAR una sala por código: sin plaza; recibe start/rival/ended. */
export function spectateRace(code: string): void {
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!normalized) return;
  startEntry({ t: "spectate", code: normalized });
}

/**
 * Abre el socket solo para presencia (conteo de aleatorio) sin entrar
 * en cola: el menú lo llama al montarse y `leaveRace` al salir a idle.
 * Si ya hay una acción en curso, no hace nada (esa conexión manda).
 */
export function connectRacePresence(): void {
  if (socket !== null || intent !== null) return;
  stopped = false;
  retries = 0;
  tokenFailures = 0;
  connect();
}

/**
 * Reautentica la presencia con la identidad guardada (nombre guest
 * tecleado después de abrir el socket). Solo en idle y sin intent:
 * en plena acción el asiento lo manda la conexión actual.
 */
export function refreshGuestIdentity(): void {
  if (stopped || intent !== null || snapshot.phase !== "idle") return;
  if (snapshot.authKind !== "guest") return;
  const live = socket;
  socket = null;
  try {
    live?.close();
  } catch {
    // Ya estaba cerrado.
  }
  connect();
}

/**
 * Libera la plaza en el servidor y cierra el socket. El `leave`
 * explícito importa: cerrar solo el socket no basta cuando la
 * presencia reconecta al instante —el servidor ve otro socket del
 * mismo jugador y nunca procesa la desconexión, y la plaza (cola o
 * lobby) queda ocupada para siempre («ya estás en una sala»).
 */
function releaseSeat(): void {
  send({ t: "leave" });
  const live = socket;
  socket = null;
  stopPing();
  try {
    live?.close();
  } catch {
    // Ya estaba cerrado.
  }
}

export function leaveRace(): void {
  releaseSeat();
  stopped = true;
  intent = null;
  pending = [];
  retries = 0;
  tokenFailures = 0;

  clearTimeout(reconnectTimer);

  snapshot = IDLE;
  announce();
}

/**
 * Posición y progreso al servidor (~4 Hz con el throttle de la web).
 *
 * Sin conexión NO se encola: la telemetría caduca en 250 ms y la
 * siguiente lectura llevará el estado bueno igual.
 */
export function sendProgress(progress: {
  landings: number;
  x: number;
  y: number;
  state: FlightState;
  thrust?: boolean;
  angle?: number;
}): void {
  if (stopped || snapshot.spectating) return;

  send({ t: "progress", ...progress });
}

/** Unity cargó y vuela: el servidor espera al otro piloto para el GO. */
export function sendReady(): void {
  if (stopped || snapshot.spectating) return;
  send({ t: "ready" });
}

/** Otra con el mismo rival, ya: el servidor solo arranca si acepta él. */
export function sendRematch(): void {
  if (stopped || snapshot.spectating) return;
  send({ t: "rematch" });
}

/** Aterrizaje bueno visto en `moonlander:match-result`. */
export function sendLanded(): void {
  if (snapshot.spectating) return;
  cleanLandingsThisRace += 1;
  deliver({ t: "landed" });
}

/** Crash visto en `moonlander:match-result`: derrota directa (§2). */
export function sendCrash(): void {
  if (snapshot.spectating) return;
  deliver({ t: "crash" });
}

/** Un final sí se guarda si no hay conexión: sin él el árbitro no sabe quién ganó. */
function deliver(frame: OutFrame): void {
  if (stopped) return;
  if (send(frame)) return;

  if (pending.length >= MAX_PENDING) {
    if (!("t" in frame) || frame.t !== "crash") return;
    // El crash manda: desplaza al landed más viejo (o al primero).
    const idx = pending.findIndex((f) => "t" in f && f.t === "landed");
    if (idx >= 0) pending.splice(idx, 1);
    else pending.shift();
  }
  pending.push(frame);
}

/* ══ SUSCRIPCIÓN ══════════════════════════════════════════════ */

/**
 * Escucha el estado de la carrera. Recibe el actual al suscribirse
 * (como `listenStatus` del chat): un menú que arranca en blanco hasta
 * la siguiente transición es un menú roto, no uno que todavía no sabe.
 *
 * NO abre la conexión —eso lo hace la primera acción del jugador—.
 */
export function listenRace(
  listener: (snapshot: RaceSnapshot) => void,
): () => void {
  listeners.add(listener);
  listener(snapshot);

  return () => {
    listeners.delete(listener);
  };
}

/** El estado actual, para leerlo fuera de React (los listeners de Unity). */
export function getRaceSnapshot(): RaceSnapshot {
  return snapshot;
}

/** El estado de la carrera para pintar, con re-render en cada frame. */
export function useRace(): RaceSnapshot {
  const [state, setState] = useState<RaceSnapshot>(() => snapshot);

  useEffect(() => listenRace(setState), []);

  return state;
}

