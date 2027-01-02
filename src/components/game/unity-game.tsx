"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Maximize2, Minimize2, Pause } from "lucide-react";
import { modes } from "@/data/modes";
import { useAuth } from "@/components/auth/auth-provider";
import { TrophyIcon } from "@/components/shared/pixel-icons";
import { ask } from "@/lib/bridge";
import type { LeaderboardData } from "@/lib/leaderboard";
import {
  guestBest,
  parseGuestMatches,
  readGuestMatchesRaw,
  recordGuestMatch,
} from "@/lib/guest-matches";
import { GameInstruments } from "@/components/game/game-instruments";
import { TouchControls } from "@/components/game/touch-controls";
import { ControlsPanel } from "@/components/game/controls-panel";
import { RaceMenu } from "@/components/game/race-menu";
import { RaceChip } from "@/components/game/race-chip";
import {
  connectRacePresence,
  getRaceSnapshot,
  leaveRace,
  sendCrash,
  sendLanded,
  sendProgress,
  sendReady,
  sendRematch,
  useRace,
  type FlightState,
} from "@/lib/race";
import { useLanguage } from "@/components/i18n/language-provider";
import { DICTIONARIES, type DictKey } from "@/lib/i18n";
import {
  keyLabel,
  useGameControls,
  useIsTouchDevice,
} from "@/lib/game-controls";

/* ── Unity WebGL player ────────────────────────────────────────
   Carga el build copiado en `public/unity/moonlander/Build/` con el
   loader oficial (`build.loader.js` → `createUnityInstance`).

   Al arrancar deja el modo elegido en el `sessionStorage` de la
   pestaña y se lo manda con `SendMessage` a la
   `APIManager` de la escena: con eso, al terminar cada partida el
   juego manda sus stats al puente `POST /api/matches` del mismo
   origen (la cookie httpOnly viaja sola) y el backend guarda la
   partida, el progreso de los logros y el nivel.

   Mientras se juega, este módulo sustituye al héroe de selección de
   modo, pero dentro de la web: el juego va en una caja que no llena
   la página, con el botón de pantalla completa en su esquina (como un
   reproductor de vídeo) y, debajo, una barra con MENU (volver a los
   modos), PAUSE y CONTROLS. La pantalla completa es la del navegador
   y, donde no existe (iPhone), se imita ocupando la ventana entera;
   ahí la barra no se ve y la pausa (Esc) trae CONTROLS y salir. */

type UnityGameProps = {
  modeId: string;
  onClose: () => void;
};

type UnityInstance = {
  SetFullscreen: (mode: number) => void;
  Quit: () => Promise<void>;
  SendMessage: (objectName: string, methodName: string, param: string) => void;
};

/* ── Resultado de la partida (puente Unity → web) ──────────────
   Unity lo manda con `moonlander:match-result` al terminar (ver
   `WebBridge.cs`); el guardado y los logros llegan aparte con
   `moonlander:match-saved` y el 401 con `moonlander:auth-required`.
   El modal se pinta aquí —con las clases de la app— para que salga
   con el estilo y el color de tema del usuario. */
type MatchOutcome = "success" | "hard" | "crash";

type MatchResult = {
  outcome: MatchOutcome;
  title: string;
  subtitle: string;
  points: number;
};

type UnlockedTier = {
  code: string;
  tier: number;
};

/* `guest`: se juega sin sesión (PLAY AS GUEST). La partida no se
   guarda y el modal lo dice, sin mandar al login. */
type SyncState = "saving" | "saved" | "auth" | "guest" | "error";

declare global {
  interface Window {
    createUnityInstance?: (
      canvas: HTMLCanvasElement,
      config: Record<string, unknown>,
      onProgress?: (progress: number) => void,
    ) => Promise<UnityInstance>;
  }
}

const BASE = "/unity/moonlander/Build";

/* Versión de la build servida. OBLIGATORIO subirla en cada build que
   se copie a `public/`: Unity cachea los artefactos en IndexedDB
   bajo company+product+version, y con la versión congelada el
   navegador sirve archivos viejos que ya no casan con el loader
   nuevo → `createUnityInstance` rechaza y sale MODULE FAULT.
   El `?v=` además rompe la caché HTTP del navegador/CDN. */
const GAME_BUILD_VERSION = "1.2.54";

/* Teclas y controles táctiles: `@/lib/game-controls` (los comparte
   con la página de ajustes). */

/**
 * ¿Es una subida a nuestra API (`POST`/`PATCH`/… a `/api/*`)?
 * El invitado no sube nada: ni la partida de Unity, ni outcomes, ni
 * ajustes. Los GET (sesión, token de carrera) sí pasan, y el
 * WebSocket de la carrera no es un fetch: es el juego en curso y no
 * persiste nada (ver `docs/MULTIPLAYER.md` §3).
 */
function isApiUpload(input: RequestInfo | URL, init?: RequestInit): boolean {
  const method = (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return false;
  const raw =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  try {
    return new URL(raw, window.location.href).pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

export function UnityGame({ modeId, onClose }: UnityGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const instanceRef = useRef<UnityInstance | null>(null);
  const router = useRouter();
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Resultado de la partida: lo notifica Unity al terminar y el
     modal lo pinta con el estilo de la app (ver comentario del tipo
     MatchResult). `sync` cuenta si el POST al backend ya llegó. */
  const [result, setResult] = useState<MatchResult | null>(null);
  /* En carrera, estrellarse no abre modal: se espera al rival en pie
     (el árbitro decide cuando él aterrice o se acabe el tiempo). */
  const [raceCrashed, setRaceCrashed] = useState(false);
  const [sync, setSync] = useState<SyncState>("saving");
  const [unlocked, setUnlocked] = useState<UnlockedTier[]>([]);

  /* Menú del módulo: raíz (pausa/salir/controles) y vista de
     controles (`ControlsPanel`). Abrirlo pausa la partida. Van ANTES
     del efecto de resultado —que cierra el menú al terminar la
     partida— porque `react-hooks` no deja usar una variable
     declarada más abajo. */
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<"root" | "options">("root");

  /* ¿Hay sesión? Los listeners de abajo se registran una sola vez,
     así que leen el valor actual de esta ref y no el del primer
     render. */
  const { isSignedIn } = useAuth();
  const signedInRef = useRef(isSignedIn);

  useEffect(() => {
    signedInRef.current = isSignedIn;
  }, [isSignedIn]);

  /* El invitado no sube nada al servidor: sin sesión cualquier
     mutación a `/api/*` solo puede dar 401, y ese 401 deja dos errores
     en la consola (el del navegador y el `Debug.LogError` de Unity).
     Unity hace sus peticiones con el `fetch` de la página (lo llama el
     loader, `fetchWithProgress`), así que mientras el juego está
     montado ese `fetch` se envuelve: si no hay sesión, toda subida a
     la API se contesta aquí mismo con un 200 vacío y no sale nada a
     la red (ni el POST de la partida, ni un outcome, ni ajustes).
     Unity lo toma por "enviado" (sin `match`, no avisa de nada) y la
     web ya apunta la partida del invitado en el navegador
     (`recordGuestMatch`). Los GET (sesión, token de carrera) y las
     Server Actions (POST a la propia página, no a `/api/`) no se
     tocan. Con sesión todo va como siempre. */
  useEffect(() => {
    const realFetch = window.fetch;
    const guardedFetch: typeof window.fetch = (input, init) => {
      if (!signedInRef.current && isApiUpload(input, init)) {
        return Promise.resolve(
          new Response("{}", {
            status: 200,
            /* Con Content-Length: sin él, el loader de Unity avisa en
               la consola ("served without Content-Length"). */
            headers: {
              "Content-Type": "application/json",
              "Content-Length": "2",
            },
          }),
        );
      }
      return realFetch.call(window, input, init);
    };
    window.fetch = guardedFetch;
    return () => {
      if (window.fetch === guardedFetch) window.fetch = realFetch;
    };
  }, []);

  /* `auth-required` llega cuando Unity recibe un 401 al guardar. El
     invitado ya no lo provoca (su POST no sale, ver arriba), pero si
     llegara se le trata igual: el modal dice que no se ha guardado y
     ofrece entrar, sin echarle de la partida. Solo si había sesión
     (caducó a mitad de partida) se manda al login, guardando `/game`
     para volver después. */
  useEffect(() => {
    /* Cómo acabó la partida se apunta en el historial (ver
       `app/api/matches/[id]/outcome`). Unity manda por separado el id
       de la partida guardada (`match-saved`) y el resultado
       (`match-result`), en cualquier orden: se guarda el primero que
       llega y, cuando están los dos, se apunta. Si pasan más de 30 s
       entre uno y otro se descarta, para no mezclar partidas. */
    const pending: {
      matchId?: { value: string; at: number };
      outcome?: { value: "landed" | "hard" | "crash"; at: number };
    } = {};
    const pairOutcome = () => {
      const { matchId, outcome } = pending;
      if (!matchId || !outcome) return;
      delete pending.matchId;
      delete pending.outcome;
      if (Math.abs(matchId.at - outcome.at) > 30_000) return;
      void fetch(`/api/matches/${matchId.value}/outcome`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome: outcome.value }),
      }).catch(() => {
        // Sin red: la partida queda guardada, solo sin resultado.
      });
    };

    const onResult = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      try {
        const parsed = JSON.parse(detail) as Partial<MatchResult>;
        if (
          parsed &&
          (parsed.outcome === "success" ||
            parsed.outcome === "hard" ||
            parsed.outcome === "crash") &&
          typeof parsed.title === "string"
        ) {
          const points = typeof parsed.points === "number" ? parsed.points : 0;
          /* La telemetría encolada del tramo anterior no debe reenviar
             tras este resultado (el rival vería el estado viejo). */
          if (telemetryTimerRef.current !== null) {
            window.clearTimeout(telemetryTimerRef.current);
            telemetryTimerRef.current = null;
          }
          telemetryLatestRef.current = null;

          const raceSnap = getRaceSnapshot();
          const inRace = modeId === "time-attack";
          /* Espectador o carrera ya terminada: nada que guardar ni modal
             que pintar — el descenso local no es una partida. */
          const suppressLocal = inRace && (raceSnap.spectating || raceSnap.phase !== "racing");
          if (!suppressLocal && !(inRace && parsed.outcome === "crash")) {
            setResult({
              outcome: parsed.outcome,
              title: parsed.title,
              subtitle:
                typeof parsed.subtitle === "string" ? parsed.subtitle : "",
              points,
            });
          }

          /* Carrera: el desenlace también va al árbitro (§4). Solo
             `success` suma aterrizaje —`hard` ya no lo emite el juego
             y se ignora—; el crash es derrota directa. El `progress`
             que va detrás lleva el recuento nuevo y la posición. */
          if (inRace && raceSnap.phase === "racing" && !raceSnap.spectating) {
            if (parsed.outcome === "success") {
              landingsRef.current += 1;
              flightStateRef.current = "landed";
              sendLanded();
              sendProgress({
                landings: landingsRef.current,
                x: lastPosRef.current.x,
                y: lastPosRef.current.y,
                state: "landed",
                thrust: false,
              });
            } else if (parsed.outcome === "crash") {
              flightStateRef.current = "crashed";
              setRaceCrashed(true);
              sendCrash();
            }
          }

          /* Identidad para guardar: en carrera manda la del socket
             (`authKind`); fuera, la sesión del provider. */
          const canSave = inRace
            ? raceSnap.authKind !== null
              ? raceSnap.authKind === "token"
              : signedInRef.current
            : signedInRef.current;
          if (!suppressLocal && canSave) {
            pending.outcome = {
              value: parsed.outcome === "success" ? "landed" : parsed.outcome,
              at: Date.now(),
            };
            pairOutcome();
          }
          /* El invitado no guarda en el backend: la partida se apunta
             en el navegador para que el ranking le enseñe dónde
             quedaría (ver lib/guest-matches.ts). */
          if (!suppressLocal && !canSave) {
            recordGuestMatch({
              mode: modeId,
              points,
              outcome: parsed.outcome,
              at: Date.now(),
            });
          }
          /* El invitado no espera ningún guardado: sale ya como
             `guest` y no se queda en SYNCING…. Con sesión no se toca:
             ya está en SYNCING desde que empezó la partida (al montar
             o con RETRY), y Unity puede avisar del guardado (`saved`)
             ANTES que del resultado: si aquí se volviera a SYNCING, se
             quedaría así para siempre. */
          if (!suppressLocal && !canSave) {
            setSync("guest");
            setUnlocked([]);
          }
          /* El menú de pausa no pinta nada encima del resultado. */
          setMenuOpen(false);
          setMenuView("root");
        }
      } catch {
        // JSON ilegible: sin modal, la partida ya se registró igual.
      }
    };

    const onSaved = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      try {
        const parsed = JSON.parse(detail) as {
          matchId?: unknown;
          unlocked?: UnlockedTier[];
        };
        if (typeof parsed?.matchId === "string") {
          pending.matchId = { value: parsed.matchId, at: Date.now() };
          pairOutcome();
        }
        setUnlocked(
          Array.isArray(parsed?.unlocked) ? parsed.unlocked : [],
        );
        setSync("saved");
      } catch {
        setSync("saved");
      }
    };

    const onAuthRequired = () => {
      if (!signedInRef.current) {
        setSync("guest");
        return;
      }
      setSync("auth");
      router.push("/signin?next=/game");
    };

    window.addEventListener("moonlander:match-result", onResult);
    window.addEventListener("moonlander:match-saved", onSaved);
    window.addEventListener("moonlander:auth-required", onAuthRequired);

    return () => {
      window.removeEventListener("moonlander:match-result", onResult);
      window.removeEventListener("moonlander:match-saved", onSaved);
      window.removeEventListener(
        "moonlander:auth-required",
        onAuthRequired,
      );
    };
  }, [router, modeId]);

  /* La escena vive de verdad cuando empieza a emitir telemetría
     (HUDController, ~12 Hz). `ready` solo dice que el runtime
     resolvió — Unity aún enseña su splash "MADE WITH Unity" unos
     segundos— así que los relojes y los botones táctiles esperan a
     esta señal para no salir sobre el logo con valores a cero. */
  /* El modo que el backend registra: el id de la tarjeta no es el
     del contrato (`time-attack` se juega como `race`). */
  const backendMode = modeId === "time-attack" ? "race" : "landing";

  const isRace = backendMode === "race";
  const race = useRace();
  const { t, tm, locale } = useLanguage();

  const raceSeed = isRace ? race.seed : null;

  /* Montar Unity espera al `start` del servidor en carrera; en los
     demás modos (y tras REMATCH, que suelta el seed) es directo. */
  const bootReady = !isRace || raceSeed !== null;

  /* Telemetría viva por boot: la clave cambia con la carrera y lo de
     la anterior deja de valer sin resets en efectos. */
  const bootKey = `${backendMode}:${raceSeed ?? ""}`;
  const [telemetryBootKey, setTelemetryBootKey] = useState<string | null>(
    null,
  );
  const telemetryLive = telemetryBootKey === bootKey;
  const [fallbackBootKey, setFallbackBootKey] = useState<string | null>(null);
  const goFallback = fallbackBootKey !== null && fallbackBootKey === bootKey;

  /* Marcas a batir en esta partida: tu mejor puntuación y el récord
     del ranking (`bestScore`), fotografiadas AL ARRANCAR (y en cada
     RETRY/boot nuevo). Con la foto previa, el modal puede decir si
     esta partida es tu top score o un récord nuevo del ranking sin
     que haber guardado ya la partida falsee la comparación.
     `null` = no se sabe (fallo al leer el ranking): no se afirma
     nada. El invitado compara contra su lista local y nunca entra
     en el ranking, así que para él no hay récord que batir. */
  const scoreMarksRef = useRef<{ best: number | null; top: number | null }>({
    best: null,
    top: null,
  });

  const refreshScoreMarks = useCallback(async () => {
    if (signedInRef.current) {
      try {
        const data = await ask<LeaderboardData>(
          "/api/leaderboard?metric=bestScore&mode=all&period=all&scope=all&limit=1",
        );
        scoreMarksRef.current = {
          best: data.me?.value ?? 0,
          top: data.entries[0]?.value ?? 0,
        };
      } catch {
        scoreMarksRef.current = { best: null, top: null };
      }
      return;
    }

    scoreMarksRef.current = {
      best: guestBest(
        parseGuestMatches(readGuestMatchesRaw()),
        "all",
      ).value,
      top: null,
    };
  }, []);

  useEffect(() => {
    void refreshScoreMarks();
  }, [bootKey, refreshScoreMarks]);

  useEffect(() => {
    if (!bootReady) return;
    const onFirstTelemetry = () => setTelemetryBootKey(bootKey);
    window.addEventListener("moonlander:telemetry", onFirstTelemetry, {
      once: true,
    });
    return () =>
      window.removeEventListener("moonlander:telemetry", onFirstTelemetry);
  }, [bootReady, bootKey]);

  /* Teclas y táctil: guardados en el navegador y compartidos con la
     página de ajustes (`@/lib/game-controls`). */
  const controls = useGameControls();
  const { bindings, touchLayout } = controls;
  const isTouchDevice = useIsTouchDevice();

  /* Con pantalla táctil, los botones salen siempre: sin ellos no se
     podría jugar. */
  const showTouch = ready && telemetryLive && !error && isTouchDevice;

  const sendTouch = (command: `${string}:${"0" | "1"}`) => {
    sendToGame("SetTouch", command);
  };

  /* Espejo de `bindings` para que el `pushState` del arranque (en un
     closure viejo) mande siempre las teclas actuales. */
  const bindingsRef = useRef(bindings);
  useEffect(() => {
    bindingsRef.current = bindings;
  }, [bindings]);

  /* Espejo del menú: si el jugador abre el menú antes de que la
     escena exista, el `pushState` reenvía la pausa perdida. */
  const menuRef = useRef(false);
  useEffect(() => {
    menuRef.current = menuOpen;
  }, [menuOpen]);

  const mode = modes.find((m) => m.id === modeId);
  const title = mode ? t(`game.mode.${mode.id}.title` as DictKey) : modeId.toUpperCase();

  /** `SendMessage` tolerante: si la escena aún no existe, Unity
      descarta el mensaje (y lo loguea); el modo ya quedó en sessionStorage. */
  const sendToGame = (method: string, param: string) => {
    try {
      instanceRef.current?.SendMessage("APIManager", method, param);
    } catch {
      // Sin escena lista todavía.
    }
  };

  /* Pantalla completa. `nativeFull`: la del navegador, sobre la
     sección (juego + barra). `fakeFull`: donde el navegador no la
     tiene (Safari de iPhone), la sección ocupa la ventana y se
     esconden el dock, el pie y el orbe del chat (CSS en
     `styles/game-immersive.css`). */
  const sectionRef = useRef<HTMLElement | null>(null);
  const [nativeFull, setNativeFull] = useState(false);
  const [fakeFull, setFakeFull] = useState(false);
  const isFull = nativeFull || fakeFull;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    const onChange = () =>
      setNativeFull(document.fullscreenElement === sectionRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (!fakeFull) return;
    document.body.classList.add("game-immersive");
    return () => document.body.classList.remove("game-immersive");
  }, [fakeFull]);

  /* Estado inicial para Unity, en cuanto la escena VIVE de verdad
     (primera telemetría: la `APIManager` ya existe). Antes se
     disparaba con temporizadores desde que `createUnityInstance`
     resolvía, y los mensajes que llegaban antes de que la escena
     creara el objeto quedaban en la consola como errores
     "object not found" de Unity en cada carga lenta. El modo, de
     todos modos, ya quedó en el sessionStorage; esto es el refuerzo (bindings y
     pausa) y basta con mandarlo una vez que hay escena, más un
     segundo envío de seguridad. */
  useEffect(() => {
    if (!ready || !telemetryLive) return;

    const push = () => {
      sendToGame("SetMode", backendMode);
      sendToGame("SetBindings", JSON.stringify(bindingsRef.current));
      sendToGame("SetPaused", menuRef.current ? "1" : "0");
    };

    push();
    const t = window.setTimeout(push, 1_500);
    return () => window.clearTimeout(t);
  }, [ready, telemetryLive, backendMode]);

  /* Pausa del juego: abrir el menú congela la partida en Unity
     (`Time.timeScale = 0`); cerrarlo la reanuda. El cronómetro usa
     tiempo escalado, así que el tiempo en pausa no cuenta en
     `timeMs`.

     Solo se manda con la escena viva (telemetría): antes de eso la
     escena no existe y el mensaje solo dejaría un error en
     consola; si el menú se abrió antes, el estado lo empuja el
     efecto de arriba al llegar la primera telemetría. `SetPaused`
     es idempotente en Unity, así que el segundo intento a 250 ms
     es solo cinturón, no necesidad. */
  useEffect(() => {
    if (!ready || !telemetryLive) return;

    const attempts = [0, 250].map((delay) =>
      window.setTimeout(
        () => sendToGame("SetPaused", menuOpen ? "1" : "0"),
        delay,
      ),
    );
    return () => attempts.forEach(window.clearTimeout);
  }, [ready, telemetryLive, menuOpen]);

  /* Cada cambio de teclas viaja al juego si ya está corriendo (si
     no, lo empuja el efecto de estado inicial al llegar la
     telemetría). Lo guarda `useGameControls`. */
  useEffect(() => {
    if (ready && telemetryLive)
      sendToGame("SetBindings", JSON.stringify(bindings));
  }, [bindings, ready, telemetryLive]);

  /* Teclado del menú mientras la partida está lista: la captura de
     teclas manda sobre todo (ESC cancela), y ESC abre el menú de
     pausa cuando está cerrado y lo cierra cuando está abierto —
     el comportamiento clásico del menú de pausa. Sin fullscreen
     automático a propósito: el navegador reserva ESC para salir
     del fullscreen y se comería la tecla. */
  useEffect(() => {
    if (!ready) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuView("root");
        setMenuOpen((currentlyOpen) => !currentlyOpen);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready]);

  /* ── Carrera multijugador (RACE) ───────────────────────────
     Todo el flujo de la carrera vive aquí y en `lib/race.ts`: el
     menú ocupa la caja mientras no hay `start`, y solo entonces se
     deja modo y seed en el sessionStorage y arranca Unity con el
     terreno que comparten los dos pilotos. */


  /* Recuento local: el servidor cuenta `landed` de forma
     autoritativa, pero el `progress` que relaya al rival lleva el
     número que pinta el chip. */
  const landingsRef = useRef(0);
  const flightStateRef = useRef<FlightState>("flying");
  /* Última posición leída de la telemetría (para el `progress` que
     va detrás de un aterrizaje, cuando ya no hay evento nuevo). */
  const lastPosRef = useRef({ x: 0, y: 0 });
  const thrustRef = useRef(false);
  const angleRef = useRef<number | undefined>(undefined);
  /* Throttle de telemetría en refs: el resultado de un descenso puede
     cancelarlo desde otro efecto (no reenviar estado pre-aterrizaje). */
  const telemetryTimerRef = useRef<number | null>(null);
  const telemetryLatestRef = useRef<{
    landings: number;
    x: number;
    y: number;
    state: FlightState;
    thrust?: boolean;
    angle?: number;
  } | null>(null);

  /* El seed llega con `start` y solo lo borran REMATCH o salir: en
     el MISMO render en que el servidor lo pone, el boot de Unity
     queda habilitado (y sigue tras `ended`, para que el overlay
     pille el juego detrás). */

  /* Intro de emparejamiento: una breve carga («seleccionando rival»)
     mientras Unity arranca detrás, para que el arranque no sea un
     salto seco del menú al juego. */
  const [introSeed, setIntroSeed] = useState<number | null>(null);
  /* Handshake de arranque: la nave rival y la propia nacen congeladas
     en Unity y despeguan con el `go` del servidor (ambos listos), con
     fallback local si el GO no llega (versiones mezcladas). */
  const [descentSeq, setDescentSeq] = useState(0);
  const readySentRef = useRef(false);
  const begunDescentRef = useRef(-1);

  useEffect(() => {
    readySentRef.current = false;
    begunDescentRef.current = -1;
  }, [raceSeed]);
  useEffect(() => {
    if (!isRace || raceSeed === null || introSeed === raceSeed) return;
    const timer = window.setTimeout(() => setIntroSeed(raceSeed), 1400);
    return () => window.clearTimeout(timer);
  }, [isRace, raceSeed, introSeed]);
  const showMatchIntro =
    isRace && raceSeed !== null && introSeed !== raceSeed;

  /* Revancha pedida en ESTA carrera (por seed): si llega otra, el botón
     nace limpio sin resets. El timeout de espera lo pone el click. */
  const [rematchAskedSeed, setRematchAskedSeed] = useState<number | null>(
    null,
  );
  const rematchWaiting =
    rematchAskedSeed !== null &&
    raceSeed !== null &&
    rematchAskedSeed === raceSeed;

  /* Salir de la pantalla deja la sala y el socket: en el protocolo
     no hay frame de «leave», desconectar ES salir. */
  useEffect(() => () => leaveRace(), []);

  /* Carrera nueva: recuento y estado de vuelo a cero. La
     reinicialización vive en un effect —`react-hooks` no deja mutar
     refs que leen otros effects desde fuera de un callback—. Corre
     antes que el de telemetría (el orden de effects es el de
     declaración). */
  useEffect(() => {
    if (!isRace || race.phase !== "racing") return;

    const reset = () => {
      landingsRef.current = 0;
      flightStateRef.current = "flying";
      lastPosRef.current = { x: 0, y: 0 };
    };

    reset();
  }, [isRace, race.phase]);

  /* Unity avisa al arrancar —y al recargar la escena con RETRY—:
     un descenso nuevo vuelve a poner el vuelo en marcha después de
     un aterrizaje. El listener se suscribe aunque la build actual
     todavía no emita el evento. */
  useEffect(() => {
    if (!isRace) return;

    const onRaceStart = () => {
      flightStateRef.current = "flying";
      setRaceCrashed(false);
      setDescentSeq((n) => n + 1);
    };

    window.addEventListener("moonlander:race-start", onRaceStart);
    return () =>
      window.removeEventListener("moonlander:race-start", onRaceStart);
  }, [isRace]);

  useEffect(() => {
    if (!isRace || race.phase !== "racing") return;

    /* Cada 100 ms como mucho (10 Hz, el mismo tope que el relay del
       servidor): a 4 Hz el rival se movía a tirones pese a la
       predicción de Unity. La telemetría llega a 20 Hz, así que
       entre envío y envío siempre hay muestra fresca que mandar. */
    const PROGRESS_FLUSH_MS = 100;
    let lastSent = 0;

    const flush = (payload: {
      landings: number;
      x: number;
      y: number;
      state: FlightState;
      thrust?: boolean;
      angle?: number;
    }) => {
      lastSent = Date.now();
      telemetryLatestRef.current = null;
      sendProgress(payload);
    };

    const onTelemetry = (event: Event) => {
      let parsed: {
        x?: unknown;
        y?: unknown;
        thrusting?: unknown;
        angle?: unknown;
      };

      try {
        parsed = JSON.parse(
          (event as CustomEvent<string>).detail,
        ) as typeof parsed;
      } catch {
        return; // JSON ilegible: sin posición nueva, sin frame.
      }

      /* `x`/`y` los añade la telemetría de Unity; si la build vieja
         no los trae, se queda la última buena. El motor y la
         inclinación viajan igual: el rival los pinta en su nave. */
      if (typeof parsed.x === "number" && Number.isFinite(parsed.x)) {
        lastPosRef.current.x = parsed.x;
      }
      if (typeof parsed.y === "number" && Number.isFinite(parsed.y)) {
        lastPosRef.current.y = parsed.y;
      }
      if (typeof parsed.thrusting === "boolean") {
        thrustRef.current = parsed.thrusting;
      }
      if (typeof parsed.angle === "number" && Number.isFinite(parsed.angle)) {
        angleRef.current = parsed.angle;
      }

      const payload = {
        landings: landingsRef.current,
        x: lastPosRef.current.x,
        y: lastPosRef.current.y,
        state: flightStateRef.current,
        thrust: thrustRef.current,
        angle: angleRef.current,
      };

      const now = Date.now();

      if (now - lastSent >= PROGRESS_FLUSH_MS) {
        if (telemetryTimerRef.current !== null) {
          window.clearTimeout(telemetryTimerRef.current);
          telemetryTimerRef.current = null;
        }
        flush(payload);
        return;
      }

      /* Cola con el último valor del tramo: si los eventos se
         cortan, el temporizador acaba mandando igual la última
         posición buena en vez de perderla. */
      telemetryLatestRef.current = payload;
      if (telemetryTimerRef.current === null) {
        telemetryTimerRef.current = window.setTimeout(
          () => {
            telemetryTimerRef.current = null;
            if (telemetryLatestRef.current) flush(telemetryLatestRef.current);
          },
          PROGRESS_FLUSH_MS - (now - lastSent),
        );
      }
    };

    window.addEventListener("moonlander:telemetry", onTelemetry);
    return () => {
      window.removeEventListener("moonlander:telemetry", onTelemetry);
      if (telemetryTimerRef.current !== null) {
        window.clearTimeout(telemetryTimerRef.current);
        telemetryTimerRef.current = null;
      }
      telemetryLatestRef.current = null;
    };
  }, [isRace, race.phase]);

  /* Handshake de arranque: al primer telemetry de cada descenso se
     avisa `ready` (pilotos, no espectadores); con el `go` del servidor
     —o el fallback local— la nave descongela (`BeginDescent`). El
     fallback cubre versiones mezcladas sin handshake. */
  useEffect(() => {
    if (!isRace || race.phase !== "racing" || !telemetryLive) return;

    if (!race.spectating && !readySentRef.current) {
      readySentRef.current = true;
      sendReady();
    }

    if (
      (race.go || goFallback) &&
      begunDescentRef.current !== descentSeq
    ) {
      try {
        instanceRef.current?.SendMessage("APIManager", "BeginDescent", "");
        begunDescentRef.current = descentSeq;
      } catch {
        // Sin escena todavía: este efecto se repite con `ready`.
      }
    }
  }, [
    isRace,
    race.phase,
    race.spectating,
    telemetryLive,
    race.go,
    goFallback,
    descentSeq,
    ready,
  ]);

  useEffect(() => {
    if (
      !isRace ||
      race.phase !== "racing" ||
      !telemetryLive ||
      race.go
    ) {
      return;
    }
    const timer = window.setTimeout(() => setFallbackBootKey(bootKey), 12_000);
    return () => window.clearTimeout(timer);
  }, [isRace, race.phase, telemetryLive, race.go, descentSeq, bootKey]);


  /* El rival del servidor → la flecha de Unity (`RivalIndicator`,
     auto-creada en modo race). El wrapper ya existente no sirve
     porque apunta a `APIManager`, así que el `SendMessage` tolerante
     se repite aquí. El `state` va tal cual del protocolo (enum en
     inglés): allí es `RivalIndicator` quien lo traduce a
     VOLANDO/ATERRIZADO/EXPLOTADO. */
  useEffect(() => {
    if (!isRace || race.phase !== "racing") return;
    /* Sin telemetría la escena aún no existe: mandar SetRival ahora
       solo dejaría un «RivalIndicator not found» en consola (el
       siguiente frame del rival llega en <1 s y este efecto se
       relanza al llegar la telemetría). */
    if (!telemetryLive) return;

    const rival = race.rival;
    if (!rival) return;

    try {
      instanceRef.current?.SendMessage(
        "RivalIndicator",
        "SetRival",
        JSON.stringify({
          x: rival.x,
          y: rival.y,
          landings: rival.landings,
          state: rival.state,
          name: race.opponent?.name ?? null,
          thrust: rival.thrust ?? null,
          hasThrust: typeof rival.thrust === "boolean",
          angle: rival.angle ?? null,
          hasAngle: typeof rival.angle === "number",
        }),
      );
    } catch {
      // Sin escena lista todavía: el siguiente frame llegará en <1 s.
    }
  }, [isRace, race.phase, race.rival, race.opponent, ready, telemetryLive]);


  /* REMATCH (§5): salir y entrar de nuevo —la sala vieja se cierra
     con `leaveRace` (y con ella el seed, que desmonta Unity) y el
     menú vuelve a ofrecer CREAR/ALEATORIO. */
  const rematch = () => {
    /* La sala y el seed los suelta `leaveRace` (y con el seed,
       Unity); el recuento lo reinicia el effect de carrera nueva. */
    leaveRace();
    /* Presencia de vuelta ya: el menú cuenta pilotos en línea nada
       más aparecer (sin esto, ALEATORIO quedaba deshabilitado). */
    connectRacePresence();
    /* El menú de pausa puede quedar abierto detrás del overlay. */
    setMenuOpen(false);
    setMenuView("root");
    setResult(null);
    setUnlocked([]);
    setSync("saving");
  };

  useEffect(() => {
    /* Sin `start` no hay terreno que cargar: el menú de la carrera
       ocupa la caja y este efecto ni se registra. */
    if (!bootReady) return;

    let cancelled = false;
    let script: HTMLScriptElement | null = null;

    /* El modo (y la semilla de la carrera) viajan al juego en el
       `sessionStorage` de la pestaña, escritos antes de arrancar
       Unity: así no dependen de cuándo esté lista la escena y la
       URL se queda limpia, sin `#mode=…&seed=…` a la vista.
       `TerrainGenerator`/`APIManager` lo leen por el puente jslib.
       En endless la semilla se borra siempre: una de carrera vieja
       no puede filtrarse a una partida en solitario. */
    const writeSessionState = () => {
      try {
        window.sessionStorage.setItem("moonlander.mode", backendMode);
        if (isRace && raceSeed !== null) {
          window.sessionStorage.setItem(
            "moonlander.seed",
            String(raceSeed),
          );
        } else {
          window.sessionStorage.removeItem("moonlander.seed");
        }
      } catch {
        // Almacenamiento bloqueado: el modo llegará por SendMessage
        // y, en carrera, la semilla común fija del motor.
      }
    };

    const clearSessionState = () => {
      try {
        window.sessionStorage.removeItem("moonlander.mode");
        window.sessionStorage.removeItem("moonlander.seed");
      } catch {
        // Sin almacenamiento tampoco hay nada que limpiar.
      }
    };

    writeSessionState();

    /* Red de seguridad para reventones del runtime: si el wasm aborta
       DESPUÉS de resolver `createUnityInstance` (lo típico cuando se
       mezclan un `build.wasm` nuevo con un `build.data` viejo servido
       desde la caché de Unity), la promesa ya se resolvió y la
       pantalla se queda congelada sin mensaje. Un crash de wasm llega
       como error no capturado de window; se convierte en el mismo
       «MODULE FAULT» con el botón que limpia caché y recarga. */
    const onRuntimeError = (event: ErrorEvent) => {
      if (cancelled) return;
      const message = String(event.message ?? "");
      if (
        /wasm-function|RuntimeError|abort\(|memory access out of bounds|out of memory/i.test(
          message,
        )
      ) {
        setError(message || "The Unity runtime stopped");
      }
    };
    window.addEventListener("error", onRuntimeError);

    /* Consola en silencio mientras el juego está montado. El
       loader y el framework vuelcan por `console.log` directo el
       arranque entero del motor (configuración de memoria, física,
       WebGL) más cada `Debug.Log` del juego —decenas de líneas por
       carga que el jugador ve en su consola—. El `print` del config
       de abajo no basta en esta build del framework (captura el
       suyo al iniciar), así que el silencio va en el grifo común:
       `console.log` a no-op desde ANTES de cargar el loader (para
       que lo que capture sea ya el no-op) hasta que el juego se
       desmonta, que restaura la consola. `console.warn` solo pierde
       las líneas de UnityCache; los errores (`console.error`, vía
       `printErr`) no se tocan: una excepción real se sigue viendo. */
    let restoreConsole: (() => void) | null = null;
    const muteGameLogs = () => {
      const realLog = console.log;
      const realWarn = console.warn;
      const isMutedWarnLine = (args: unknown[]) =>
        typeof args[0] === "string" &&
        (args[0].startsWith("[UnityCache]") ||
          args[0].includes("GL Driver Message"));
      console.log = () => {};
      console.warn = (...args: unknown[]) => {
        if (!isMutedWarnLine(args)) realWarn(...args);
      };
      restoreConsole = () => {
        console.log = realLog;
        console.warn = realWarn;
      };
    };

    const boot = async () => {
      try {
        const canvas = canvasRef.current;
        if (!canvas) return;

        muteGameLogs();

        // Evita doble arranque en StrictMode: si el loader ya está en
        // el documento, reutilizarlo en vez de inyectarlo otra vez.
        // Lleva `?v=` de la build: con una versión nueva el loader
        // viejo (cacheado por el navegador) no se reutiliza.
        const loaderUrl = `${BASE}/build.loader.js?v=${GAME_BUILD_VERSION}`;
        const existing = document.querySelector<HTMLScriptElement>(
          `script[src="${loaderUrl}"]`,
        );

        const loadScript = () =>
          new Promise<void>((resolve, reject) => {
            if (existing) {
              resolve();
              return;
            }
            script = document.createElement("script");
            script.src = loaderUrl;
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () =>
              reject(new Error("The Unity loader could not be loaded"));
            document.body.appendChild(script);
          });

        await loadScript();
        if (cancelled) return;

        if (typeof window.createUnityInstance !== "function") {
          throw new Error("Unity did not expose createUnityInstance");
        }

        const instance = await window.createUnityInstance(
          canvas,
          {
            arguments: [],
            dataUrl: `${BASE}/build.data?v=${GAME_BUILD_VERSION}`,
            frameworkUrl: `${BASE}/build.framework.js?v=${GAME_BUILD_VERSION}`,
            codeUrl: `${BASE}/build.wasm?v=${GAME_BUILD_VERSION}`,
            companyName: "DefaultCompany",
            productName: "MoonLander",
            productVersion: GAME_BUILD_VERSION,
            /* Tope de devicePixelRatio: sin él, en pantallas retina el
               canvas se renderiza a 2×–3× píxeles (y con HDR +
               postproceso de URP el coste se multiplica), una de las
               causas de los tirones. 1,5 conserva nitidez sin
               disparar el tamaño del framebuffer. */
            devicePixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
            /* Consola limpia jugando: el `print` del módulo es el
               grifo del stdout del motor (configuración de memoria,
               backend de física, WebGL, contexto) y de cada
               `Debug.Log` del juego. Silenciándolo no sale nada de
               eso en la consola del navegador. `printErr` queda
               intacto a propósito: las excepciones y errores reales
               de Unity siguen viéndose como errores. */
            print: () => {},
            showBanner: (msg: string, type: string) => {
              if (type === "error") setError(String(msg));
            },
          },
          (p) => {
            if (!cancelled) setProgress(p);
          },
        );

        if (cancelled) {
          await instance.Quit();
          return;
        }

        instanceRef.current = instance;
        setReady(true);
        /* La consola sigue silenciada mientras el juego esté
           montado (los `Debug.Log` de partida también van por ahí);
           se restaura al desmontar o si el arranque falla. */

        /* El estado inicial (modo/bindings/pausa) lo empuja el
           efecto que espera a la primera telemetría: mandar
           `SendMessage` desde aquí, nada más resolver
           `createUnityInstance`, chocaba con la escena aún sin
           crear y dejaba errores «object not found» en consola en
           cada carga lenta. El modo, de todos modos, viaja en el
           sessionStorage como respaldo. */
      } catch (err) {
        restoreConsole?.();
        if (!cancelled) {
          /* `createUnityInstance` rechaza con un string (no con un
             Error): con `err.message` se perdía la causa real y se
             enseñaba un genérico. Se enseña lo que venga. */
          const detail =
            err instanceof Error
              ? err.message
              : typeof err === "string"
                ? err
                : JSON.stringify(err);
          setError(detail || "Unity could not start");
        }
      }
    };

    boot();

    return () => {
      /* Estado de boot limpio para la siguiente carrera. */
      setReady(false);
      setProgress(0);
      setError(null);
      setResult(null);
      setRaceCrashed(false);
      setUnlocked([]);
      cancelled = true;
      restoreConsole?.();
      window.removeEventListener("error", onRuntimeError);
      clearSessionState();
      const instance = instanceRef.current;
      instanceRef.current = null;
      if (instance) {
        instance.Quit().catch(() => {});
      }
      // Solo se retira el script si lo creó esta instancia; si ya
      // existía (StrictMode / segundo modo) se deja para reutilizar.
      if (script) {
        script.remove();
        script = null;
      }
    };
  }, [backendMode, bootReady, isRace, raceSeed]);

  const toggleFullscreen = () => {
    if (fakeFull) {
      setFakeFull(false);
      return;
    }
    const section = sectionRef.current;
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
        return;
      }
      if (section && typeof section.requestFullscreen === "function") {
        void section.requestFullscreen().catch(() => setFakeFull(true));
        /* Hay navegadores (vistas web dentro de apps) que ni entran ni
           fallan: si en medio segundo no hay pantalla completa, se
           imita. */
        window.setTimeout(() => {
          if (!document.fullscreenElement) setFakeFull(true);
        }, 500);
        return;
      }
    } catch {
      // Sin Fullscreen API: se imita abajo.
    }
    setFakeFull(true);
  };

  /* Salir al menú: si el jugador está en pantalla completa, se sale
     antes para no dejar la web encerrada. */
  const exitToMenu = () => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Sin Fullscreen API: nada que salir.
    }
    onClose();
  };

  /* Reintento desde el modal de resultado: recarga la escena entera
     en Unity (partida limpia) y esconde el modal; la escena nueva
     notificará el siguiente final como si nada. */
  const retry = () => {
    /* En carrera el vuelo lo reanuncia el propio Unity con
       `moonlander:race-start` al recargar la escena (arriba). */
    setResult(null);
    setUnlocked([]);
    setSync("saving");
    /* La partida que acaba de guardarse ya es la marca a batir en
       la siguiente: se fotografía de nuevo antes de despegar. */
    void refreshScoreMarks();
    sendToGame("Restart", "");
  };

  const closeMenu = () => {
    setMenuView("root");
    setMenuOpen(false);
  };

  const openMenu = () => {
    setMenuView("root");
    setMenuOpen(true);
  };

  /* Atajo F para la pantalla completa (Unity no usa la F). No con el
     menú abierto: ahí se están cambiando teclas. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "KeyF" || event.repeat || menuRef.current) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select")) return;
      event.preventDefault();
      toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* ¿Esta puntuación es tu top score, o un récord nuevo del
     ranking? Contra la foto de marcas del arranque (refreshScoreMarks):
     hace falta superarlas, no igualarlas. */
  const marks = scoreMarksRef.current;
  const isTopScore =
    result !== null &&
    result.points > 0 &&
    marks.best !== null &&
    result.points > marks.best;
  const isRankingRecord =
    result !== null &&
    result.points > 0 &&
    marks.top !== null &&
    result.points > marks.top;

  return (
    <section
      ref={sectionRef}
      aria-label={`Lunar Lander — ${title}`}
      className={
        isFull
          ? "game-screen game-screen--full fixed inset-0 z-[60] flex items-center justify-center bg-void"
          : "game-screen mx-auto flex w-full max-w-[114rem] flex-col items-center gap-2 px-3 pt-3 pb-4 sm:px-8 sm:pt-4"
      }
    >
      {/* Volver a elegir modo, encima de la caja, a la izquierda. */}
      {!isFull && (
        <div className="game-screen__bar flex">
          <button
            type="button"
            onClick={exitToMenu}
            className="hud inline-flex min-h-11 cursor-pointer items-center gap-2 pr-3 !text-[0.875rem] text-vector transition-colors hover:text-neon"
          >
            <ArrowLeft size={18} strokeWidth={2} aria-hidden />
            {t("game.menu")}
          </button>
        </div>
      )}

      <div className="game-screen__crt relative overflow-hidden border border-neon/50 bg-black shadow-[0_0_24px_var(--glow-soft)]">
        {/* Pausa y pantalla completa, en la esquina de la caja como en
            un reproductor de vídeo. Por encima del juego y de la carga,
            por debajo de la pausa y del resultado (z-10). La pausa es
            la única puerta al menú en el móvil (allí no hay ESC). */}
        <div className="absolute right-2 top-2 z-[5] flex gap-2">
          {ready && bootReady && !error && (
            <button
              type="button"
              onClick={openMenu}
              aria-label={t("game.pauseAria")}
              aria-keyshortcuts="Escape"
              title={t("game.pauseHint")}
              className="grid h-11 w-11 cursor-pointer place-items-center border border-vector-line bg-void/70 text-vector transition-colors hover:border-neon hover:text-neon"
            >
              <Pause size={20} strokeWidth={2} aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFull ? t("game.exitFullscreenAria") : t("game.fullscreenAria")}
            aria-keyshortcuts="F"
            aria-pressed={isFull}
            title={isFull ? `${t("game.exitFullscreenAria")} (F)` : `${t("game.fullscreenAria")} (F)`}
            className="game-screen__full grid h-11 w-11 cursor-pointer place-items-center border border-vector-line bg-void/70 text-vector transition-colors hover:border-neon hover:text-neon"
          >
            {isFull ? (
              <Minimize2 size={20} strokeWidth={2} aria-hidden />
            ) : (
              <Maximize2 size={20} strokeWidth={2} aria-hidden />
            )}
          </button>
        </div>
        <canvas
          ref={canvasRef}
          id="unity-canvas"
          width={960}
          height={600}
          tabIndex={-1}
          className="block h-full w-full object-contain"
        />

        {/* Menú de la carrera: ocupa la caja mientras no haya
            `start` (z-4, por debajo del botón de pantalla completa). */}
        {!bootReady && <RaceMenu />}

        {/* Relojes del HUD: llegan con la telemetría de Unity y se
            quedan por debajo del menú de pausa y del modal (z-10),
            que los tapan al abrirlos. Solo cuando la escena emite de
            verdad (`telemetryLive`): en la carga y sobre el splash
            "MADE WITH Unity" saldrían a cero. */}
        {bootReady && ready && telemetryLive && <GameInstruments />}

        {/* Marcador del rival, solo en carrera y hasta que llegue el
            overlay de resultado (también z-10). */}
        {isRace && race.phase === "racing" && race.rival && (
          <RaceChip rival={race.rival} />
        )}

        {/* Controles táctiles para móvil: botones o joystick según lo
            elegido en CONTROLS. */}
        {showTouch && !race.spectating && (
          <TouchControls
            layout={touchLayout}
            suspended={
              menuOpen || result !== null || race.phase === "ended" || raceCrashed
            }
            send={sendTouch}
          />
        )}

        {/* Pantalla de carga propia: tapa el canvas hasta que la
            escena emite (`telemetryLive`). Mientras descarga hay barra
            de progreso; con la runtime cargada, aviso de inicialización.
            Sustituye a la splash "MADE WITH Unity" del player, que
            queda apagada en ProjectSettings. En carrera no sale hasta
            el `start`: mientras tanto el menú es quien ocupa la caja. */}
        {bootReady && !telemetryLive && !error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-void px-6 text-center">
            <div className="flex flex-col items-center gap-2">
              <p className="hud text-[0.6rem] tracking-widest text-vector-dim">
                LUNAR TRAILS · VECTOR ARCADE
              </p>
              <h2 className="hud glow-text text-xl text-vector sm:text-3xl">
                LUNAR LANDER
              </h2>
              <span aria-hidden className="block h-px w-40 bg-vector-line" />
            </div>

            {ready ? (
              <>
                <p className="hud blink text-neon">{t("game.initializing")}</p>
                <div aria-hidden className="flex gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className="blink block h-1.5 w-1.5 bg-neon"
                      style={{ animationDelay: `${i * 0.22}s` }}
                    />
                  ))}
                </div>
                <p className="hud text-[0.6rem] tracking-widest text-vector-mid">
                  {t("game.preparingDeck")}
                </p>
              </>
            ) : (
              <>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress * 100)}
                  aria-label={t("game.loadingAria")}
                  className="h-2 w-56 overflow-hidden border border-vector-line"
                >
                  <div
                    className="h-full bg-neon transition-[width]"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </div>
                <p className="hud text-vector-dim">
                  {Math.round(progress * 100)}%
                </p>
              </>
            )}
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-void/90 p-6 text-center">
            <p className="hud text-red-400">{t("game.moduleFault")}</p>
            <p className="hud max-w-[62ch] text-[0.8rem] leading-relaxed break-words text-vector-dim">
              {tm(error)}
            </p>
            <button
              type="button"
              onClick={() => {
                /* La causa más común de un arranque roto es caché
                   vieja (IndexedDB UnityCache + Cache API) de una
                   build anterior: se limpia y se recarga. */
                const clear = async () => {
                  try {
                    if ("caches" in window) {
                      const names = await caches.keys();
                      await Promise.all(names.map((n) => caches.delete(n)));
                    }
                  } catch {
                    // Sin Cache API: se sigue con la recarga.
                  }
                  try {
                    const dbs =
                      "indexedDB" in window &&
                      typeof indexedDB.databases === "function"
                        ? await indexedDB.databases()
                        : [];
                    await Promise.all(
                      dbs
                        .map((d) => d.name)
                        .filter(
                          (n): n is string =>
                            typeof n === "string" &&
                            /unity|Unity/i.test(n),
                        )
                        .map(
                          (n) =>
                            new Promise<void>((resolve) => {
                              const req = indexedDB.deleteDatabase(n);
                              req.onsuccess = () => resolve();
                              req.onerror = () => resolve();
                              req.onblocked = () => resolve();
                            }),
                        ),
                    );
                  } catch {
                    // Sin IndexedDB listable: se sigue con la recarga.
                  }
                  window.location.reload();
                };
                void clear();
              }}
              className="hud mt-2 cursor-pointer border-2 border-neon bg-neon px-6 py-2.5 font-semibold text-void transition-colors hover:bg-void hover:text-neon"
            >
              {t("game.retryCache")}
            </button>
          </div>
        )}

        {/* Pausa: congela la partida mientras está abierto
            (`SetPaused`). RESUME vuelve a la partida, CONTROLS abre
            la vista de controles (rebind de teclas) y EXIT TO MENU
            sale al menú del juego (también desde pantalla completa). */}
        {menuOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("game.menuAria")}
            className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto bg-void/90 p-4"
          >
            <div className="wire glow-ring my-auto max-h-[90%] w-full max-w-md overflow-y-auto bg-void px-5 py-5 sm:px-6 sm:py-6">
              {menuView === "root" ? (
                <div className="space-y-4">
                  <p className="hud text-center text-vector">{t("game.paused")}</p>
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={closeMenu}
                      className="hud w-full cursor-pointer border-2 border-neon bg-neon py-2.5 font-semibold text-void transition-colors hover:bg-void hover:text-neon"
                    >
                      {t("game.resume")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMenuView("options")}
                      className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector transition-colors hover:border-neon hover:text-neon"
                    >
                      {t("game.controls")}
                    </button>
                    <button
                      type="button"
                      onClick={exitToMenu}
                      className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector-dim transition-colors hover:border-neon hover:text-neon"
                    >
                      {t("game.exitToMenu")}
                    </button>
                  </div>
                  {/* En un aparato táctil no hay ESC: se cierra con RESUME. */}
                  {!isTouchDevice && (
                    <p className="hud text-center text-[0.65rem] text-vector-mid">
                      {t("game.escToClose")}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-center">
                    <p className="hud text-vector">{t("game.controls")}</p>
                    <p className="hud mt-1 text-[0.65rem] tracking-widest text-vector-mid">
                      {isTouchDevice ? t("game.touchKeyboard") : t("game.keyboard")}
                    </p>
                  </div>

                  <ControlsPanel
                    controls={controls}
                    onBack={() => setMenuView("root")}
                  />
                </div>
              )}
            </div>
          </div>
        )}
        {/* Modal de fin de partida: lo notifica Unity y lo pinta la
            web, así sale con el estilo de la app y el color de tema
            del usuario (`text-neon` sigue al acento elegido). El éxito
            va en neón, el aterrizaje duro en fuego y el crash en
            alerta, como en el resto del sitio. */}
        {result && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("game.matchResultAria")}
            className="absolute inset-0 z-10 flex items-center justify-center bg-void/90 p-4"
          >
            <div className="wire glow-ring w-full max-w-sm bg-void px-6 py-6">
              <div className="space-y-4 text-center">
                <p
                  className={`hud text-lg font-semibold ${
                    result.outcome === "success"
                      ? "text-neon"
                      : result.outcome === "hard"
                        ? "text-[#ff7a1a]"
                        : "text-[#ff3b52]"
                  }`}
                >
                  {tm(result.title)}
                </p>
                {result.subtitle && (
                  <p className="hud text-[0.7rem] leading-relaxed tracking-widest text-vector-mid">
                    {tm(result.subtitle)}
                  </p>
                )}

                {/* Puntuaje de la partida: en vuelo siempre es 0, así
                    que el HUD ya no lo enseña y sale aquí al aterrizar. */}
                {result.outcome === "success" && (
                  <p className="hud text-2xl font-semibold tracking-widest text-neon">
                    {result.points.toLocaleString("en-US")}
                    <span className="ml-2 text-[0.7rem] text-vector-mid">
                      {t("game.resultPoints")}
                    </span>
                  </p>
                )}

                {/* Marca batida: récord del ranking (sólido, es el
                    techo) o tu top score (contorno). Un récord
                    implica top score, así que se enseña el mayor. */}
                {isRankingRecord && (
                  <p className="hud mx-auto flex w-fit items-center gap-2 border border-neon bg-neon px-3 py-1.5 text-[0.7rem] font-semibold tracking-widest text-void">
                    <TrophyIcon size={16} />
                    {t("game.newRankingRecord")}
                  </p>
                )}
                {!isRankingRecord && isTopScore && (
                  <p className="hud mx-auto flex w-fit items-center gap-2 border border-neon/70 bg-neon/10 px-3 py-1.5 text-[0.7rem] font-semibold tracking-widest text-neon">
                    <TrophyIcon size={16} />
                    {t("game.newTopScore")}
                  </p>
                )}

                {unlocked.length > 0 && (
                  <div className="border-y border-vector-line py-3">
                    <p className="hud text-[0.65rem] tracking-widest text-neon">
                      {t("game.achievementsUnlocked")}
                    </p>
                    <ul className="hud mt-2 space-y-1.5 text-[0.7rem] tracking-widest">
                      {unlocked.map((item) => {
                        const titleKey = `ach.${item.code}.title` as DictKey;
                        const name =
                          titleKey in DICTIONARIES[locale]
                            ? t(titleKey)
                            : item.code;
                        return (
                          <li
                            key={`${item.code}-${item.tier}`}
                            className="flex items-center justify-center gap-2 border border-neon/60 bg-neon/10 px-2 py-1.5 text-neon"
                          >
                            <TrophyIcon size={16} />
                            <span>{name.toUpperCase()}</span>
                            <span className="text-vector-mid">
                              · {t("game.tier", { n: item.tier })}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <p className="hud text-[0.65rem] tracking-widest text-vector-mid">
                  {sync === "saving" && t("game.syncing")}
                  {sync === "saved" && t("game.synced")}
                  {sync === "auth" && t("game.notSignedIn")}
                  {sync === "guest" && t("game.guestNotSaved")}
                  {sync === "error" && t("game.notSaved")}
                </p>

                <div className="flex flex-col gap-3">
                  {/* En carrera un crash es definitivo: sin RETRY no
                      se puede resucitar al piloto que el árbitro ya
                      da por fuera. El aterrizaje bueno sí lo ofrece,
                      que es como sigue la carrera. */}
                  {!(isRace && result.outcome === "crash") && (
                    <button
                      type="button"
                      onClick={retry}
                      className="hud w-full cursor-pointer border-2 border-neon bg-neon py-2.5 font-semibold text-void transition-colors hover:bg-void hover:text-neon"
                    >
                      {t("game.retry")}
                    </button>
                  )}
                  {sync === "guest" && (
                    <button
                      type="button"
                      onClick={() => router.push("/signin?next=/game")}
                      className="hud w-full cursor-pointer border border-neon py-2.5 text-neon transition-colors hover:bg-neon hover:text-void"
                    >
                      {t("game.signInToSave")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={exitToMenu}
                    className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector-dim transition-colors hover:border-neon hover:text-neon"
                  >
                    {t("game.exitToMenu")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Estrellado en carrera: sin modal, se espera al rival en pie
            con el chip y el indicador a la vista. */}
        {isRace && raceCrashed && race.phase === "racing" && !race.result && (
          <div className="absolute inset-x-0 bottom-16 z-[6] flex justify-center">
            <div className="flex items-center gap-3 border border-[#ff3b52]/60 bg-void/85 px-4 py-2.5">
              <p className="hud text-[0.65rem] tracking-widest text-[#ff3b52]">
                {t("race.waitingRival")}
              </p>
              <button
                type="button"
                onClick={exitToMenu}
                className="hud-chip cursor-pointer border border-vector-line px-2.5 py-1 text-[0.6rem] transition-colors hover:border-neon hover:text-neon"
              >
                {t("game.exit")}
              </button>
            </div>
          </div>
        )}

        {/* Intro de emparejamiento: se ve mientras Unity carga detrás. */}
        {showMatchIntro && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute inset-0 z-[6] flex flex-col items-center justify-center gap-3 bg-void/85 text-center"
          >
            <p className="hud text-[0.65rem] tracking-widest text-vector-mid">
              {race.spectating ? t("race.spectatingSelected") : t("race.winnerSelected")}
            </p>
            <p className="hud glow-text text-xl text-neon sm:text-2xl">
              {race.opponent?.name ?? t("profile.pilot")}
            </p>
            <p className="hud blink text-[0.7rem] tracking-widest text-vector-dim">
              {t("race.preparingTerrain")}
            </p>
          </div>
        )}

        {/* Overlay de fin de carrera: lo pinta la web por encima del
            juego y del modal de resultado (mismo z-10, pero va después
            en el DOM, así que gana). El motivo lo manda el árbitro. */}
        {isRace && race.phase === "ended" && race.result && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("game.raceResultAria")}
            className="absolute inset-0 z-10 flex items-center justify-center bg-void/90 p-4"
          >
            <div className="wire glow-ring w-full max-w-sm bg-void px-6 py-6">
              <div className="space-y-4 text-center">
                <p
                  className={`hud text-lg font-semibold ${
                    race.result.result === "win"
                      ? "text-neon"
                      : race.result.result === "lose"
                        ? "text-[#ff3b52]"
                        : "text-vector"
                  }`}
                >
                  {race.spectating
                    ? t("race.raceFinished")
                    : race.result.result === "win"
                      ? t("race.youWin")
                      : race.result.result === "lose"
                        ? t("race.rivalWins")
                        : t("race.draw")}
                </p>

                {race.result.reason && (
                  <p className="hud text-[0.7rem] leading-relaxed tracking-widest text-vector-mid">
                    {(() => {
                      const rk = `race.reason.${race.result.reason}` as DictKey;
                      return rk in DICTIONARIES[locale]
                        ? t(rk)
                        : race.result.reason;
                    })()}
                  </p>
                )}

                {race.result.unlocked && race.result.unlocked.length > 0 && (
                  <div className="space-y-1">
                    {race.result.unlocked.map((u) => (
                      <p
                        key={u.code}
                        className="hud mx-auto flex w-fit items-center gap-2 border border-neon/60 bg-neon/10 px-2 py-1.5 text-[0.7rem] leading-relaxed tracking-widest text-neon"
                      >
                        <TrophyIcon size={14} />
                        <span>
                          {t("race.unlockedLine", {
                            title: (
                              `ach.${u.code}.title` in DICTIONARIES[locale]
                                ? t(`ach.${u.code}.title` as DictKey)
                                : u.title
                            ).toUpperCase(),
                          })}
                        </span>
                      </p>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-3">
                  {!race.spectating && (
                    <>
                      <button
                        type="button"
                        disabled={rematchWaiting}
                        onClick={() => {
                          sendRematch();
                          setRematchAskedSeed(raceSeed);
                          window.setTimeout(
                            () => setRematchAskedSeed(null),
                            30_000,
                          );
                        }}
                        className="hud w-full cursor-pointer border-2 border-neon bg-neon py-2.5 font-semibold text-void transition-colors hover:bg-void hover:text-neon disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {rematchWaiting
                          ? t("race.rematchWaiting")
                          : race.rematchOffer
                            ? t("race.rematchAccept")
                            : t("race.rematch")}
                      </button>
                      <button
                        type="button"
                        onClick={rematch}
                        className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector-dim transition-colors hover:border-neon hover:text-neon"
                      >
                        {t("race.rematchMenu")}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={exitToMenu}
                    className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector-dim transition-colors hover:border-neon hover:text-neon"
                  >
                    {t("game.exitToMenu")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controles, debajo de la caja: qué tecla hace cada cosa, con las
          teclas que tenga puestas el jugador (se cambian en la pausa →
          CONTROLS o en /settings). En un aparato táctil no salen: ahí
          están los botones de la pantalla. En pantalla completa tampoco. */}
      {!isFull && !isTouchDevice && (
        <dl className="game-screen__bar flex flex-wrap items-center justify-center gap-x-6 gap-y-3 pt-2">
          {[
            /* Girar va junto: cada juego de teclas, izquierda y derecha
               seguidas (← → y A D). */
            {
              sets: bindings.left.map((code, i) => [code, bindings.right[i]]),
              label: t("game.rotate"),
            },
            { sets: bindings.thrust.map((code) => [code]), label: t("game.thrust") },
            { sets: [["Escape"]], label: t("game.pause") },
            { sets: [["KeyF"]], label: t("game.fullscreen") },
          ].map(({ sets, label }) => (
            <div key={label} className="flex items-center gap-2">
              <dt className="flex items-center gap-1">
                {sets.map((codes, i) => (
                  <span key={codes.join()} className="flex items-center gap-1">
                    {i > 0 && (
                      <span aria-hidden className="px-0.5 text-vector-dim">
                        /
                      </span>
                    )}
                    {codes.filter(Boolean).map((code) => (
                      <kbd
                        key={code}
                        className="hud grid min-w-8 place-items-center border border-vector-dim px-1.5 py-1 !text-[0.875rem] !tracking-normal text-vector"
                      >
                        {code === "Escape" ? "ESC" : keyLabel(code)}
                      </kbd>
                    ))}
                  </span>
                ))}
              </dt>
              <dd className="hud !text-[0.875rem] !tracking-[0.12em] text-vector">{label}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
