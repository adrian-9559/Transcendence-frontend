"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Maximize2, Minimize2 } from "lucide-react";
import { modes } from "@/data/modes";
import { useAuth } from "@/components/auth/auth-provider";
import { recordGuestMatch } from "@/lib/guest-matches";
import { GameInstruments } from "@/components/game/game-instruments";
import { TouchControls, type TouchLayout } from "@/components/game/touch-controls";
import { RaceMenu } from "@/components/game/race-menu";
import { RaceChip } from "@/components/game/race-chip";
import {
  getRaceSnapshot,
  leaveRace,
  sendCrash,
  sendLanded,
  sendProgress,
  useRace,
  type FlightState,
} from "@/lib/race";

/* ── Unity WebGL player ────────────────────────────────────────
   Carga el build copiado en `public/unity/moonlander/Build/` con el
   loader oficial (`build.loader.js` → `createUnityInstance`).

   Al arrancar escribe el modo elegido en el hash de la URL
   (`#mode=landing|race`) y se lo manda con `SendMessage` a la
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
const GAME_BUILD_VERSION = "1.2.39";

/* ── Bindings (teclas) ────────────────────────────────────────
   Una acción = una o varias teclas (los mismos defaults que traía
   el juego: flechas, WASD y espacio). Se capturan con `event.code`
   (tecla física, independiente del layout), se guardan en
   `localStorage` y viajan a Unity por `SendMessage("SetBindings",
   json)` — Unity las aplica en `LanderController`. */

type BindingAction = "left" | "right" | "thrust";
type Bindings = Record<BindingAction, string[]>;

const DEFAULT_BINDINGS: Bindings = {
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  thrust: ["Space", "ArrowUp", "KeyW"],
};

const BINDINGS_STORAGE = "moonlander.bindings";

/** Teclas que Unity sabe traducir (hay que mantenerlas en sincronía
    con `APIManager.ControlFor`, §docs/UNITY.md). */
const SUPPORTED_CODES = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
]);

const KEY_LABELS: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Space: "SPACE",
};

function keyLabel(code: string): string {
  return KEY_LABELS[code] ?? code.replace(/^Key/, "").replace(/^Digit/, "");
}

function loadBindings(): Bindings {
  if (typeof window === "undefined") return { ...DEFAULT_BINDINGS };
  try {
    const raw = window.localStorage.getItem(BINDINGS_STORAGE);
    if (!raw) return { ...DEFAULT_BINDINGS };
    const saved = JSON.parse(raw) as Partial<Bindings>;
    const merged = { ...DEFAULT_BINDINGS };
    for (const action of ["left", "right", "thrust"] as const) {
      const codes = saved[action];
      if (Array.isArray(codes)) {
        const valid = codes.filter(
          (c): c is string => typeof c === "string" && SUPPORTED_CODES.has(c),
        );
        if (valid.length > 0) merged[action] = valid;
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_BINDINGS };
  }
}

function saveBindings(bindings: Bindings): void {
  try {
    window.localStorage.setItem(BINDINGS_STORAGE, JSON.stringify(bindings));
  } catch {
    // localStorage lleno o bloqueado: los bindings viven en esta sesión.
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
  const [sync, setSync] = useState<SyncState>("saving");
  const [unlocked, setUnlocked] = useState<UnlockedTier[]>([]);

  /* Menú del módulo: raíz (pausa/salir/opciones) y vista de
     opciones (rebind de teclas). Abrirlo pausa la partida. Van ANTES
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

  /* Sin sesión Unity recibe un 401 al guardar y avisa con
     `auth-required`. Para el invitado eso es lo normal: el modal dice
     que no se ha guardado y ofrece entrar, sin echarle de la partida.
     Solo si había sesión (caducó a mitad de partida) se manda al
     login, guardando `/game` para volver después. */
  useEffect(() => {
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
          const points =
            typeof parsed.points === "number" ? parsed.points : 0;
          setResult({
            outcome: parsed.outcome,
            title: parsed.title,
            subtitle:
              typeof parsed.subtitle === "string" ? parsed.subtitle : "",
            points,
          });

          /* Carrera: el desenlace también va al árbitro (§4). Solo
             `success` suma aterrizaje —`hard` ya no lo emite el juego
             y se ignora—; el crash es derrota directa. El `progress`
             que va detrás lleva el recuento nuevo y la posición. */
          if (
            modeId === "time-attack" &&
            getRaceSnapshot().phase === "racing"
          ) {
            if (parsed.outcome === "success") {
              landingsRef.current += 1;
              flightStateRef.current = "landed";
              sendLanded();
              sendProgress({
                landings: landingsRef.current,
                x: lastPosRef.current.x,
                y: lastPosRef.current.y,
                state: "landed",
              });
            } else if (parsed.outcome === "crash") {
              flightStateRef.current = "crashed";
              sendCrash();
            }
          }

          /* El invitado no guarda en el backend: la partida se apunta
             en el navegador para que el ranking le enseñe dónde
             quedaría (ver lib/guest-matches.ts). */
          if (!signedInRef.current) {
            recordGuestMatch({
              mode: modeId,
              points,
              outcome: parsed.outcome,
              at: Date.now(),
            });
          }
          /* El 401 puede llegar antes que el resultado: el invitado
             sale ya como `guest` y no se queda en SYNCING… */
          setSync(signedInRef.current ? "saving" : "guest");
          setUnlocked([]);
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
          unlocked?: UnlockedTier[];
        };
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
  const [telemetryLive, setTelemetryLive] = useState(false);

  useEffect(() => {
    const onFirstTelemetry = () => setTelemetryLive(true);
    window.addEventListener("moonlander:telemetry", onFirstTelemetry, {
      once: true,
    });
    return () =>
      window.removeEventListener("moonlander:telemetry", onFirstTelemetry);
  }, []);

  /* Menú del módulo: la vista de opciones (rebind de teclas) vive
     con él; abrirlo pausa la partida. */
  const [bindings, setBindings] = useState<Bindings>(loadBindings);
  const [capturing, setCapturing] = useState<{
    action: BindingAction;
    index: number;
  } | null>(null);

  /* Controles táctiles (móvil): visibilidad y distribución, en
     `localStorage` como los bindings. AUTO los enseña solo si el
     aparato es táctil; ON/OFF los fuerzan. */
  type TouchMode = "auto" | "on" | "off";
  const TOUCH_MODE_KEY = "moonlander.touch-mode";
  const TOUCH_LAYOUT_KEY = "moonlander.touch-layout";

  const [touchMode, setTouchMode] = useState<TouchMode>(() => {
    if (typeof window === "undefined") return "auto";
    const saved = window.localStorage.getItem(TOUCH_MODE_KEY);
    return saved === "on" || saved === "off" || saved === "auto"
      ? saved
      : "auto";
  });
  const [touchLayout, setTouchLayout] = useState<TouchLayout>(() => {
    if (typeof window === "undefined") return "buttons";
    return window.localStorage.getItem(TOUCH_LAYOUT_KEY) === "stick"
      ? "stick"
      : "buttons";
  });
  const [isTouchDevice] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      "ontouchstart" in window ||
      (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0)
    );
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(TOUCH_MODE_KEY, touchMode);
    } catch {
      // localStorage lleno o bloqueado: vive en esta sesión.
    }
  }, [touchMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TOUCH_LAYOUT_KEY, touchLayout);
    } catch {
      // localStorage lleno o bloqueado: vive en esta sesión.
    }
  }, [touchLayout]);

  const showTouch =
    ready &&
    telemetryLive &&
    !error &&
    touchMode !== "off" &&
    (touchMode === "on" || isTouchDevice);

  const sendTouch = (command: `${string}:${"0" | "1"}`) => {
    sendToGame("SetTouch", command);
  };

  /* Espejo de `bindings` para que el `pushState` del arranque (en un
     closure viejo) mande siempre las teclas actuales. */
  const bindingsRef = useRef<Bindings>(bindings);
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
  const title = mode?.title ?? modeId.toUpperCase();
  /* El modo que el backend registra: el id de la tarjeta no es el
     del contrato (`time-attack` se juega como `race`). */
  const backendMode = modeId === "time-attack" ? "race" : "landing";

  /** `SendMessage` tolerante: si la escena aún no existe, Unity
      descarta el mensaje (y lo loguea); el hash cubre el modo. */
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

  /* Pausa del juego: abrir el menú congela la partida en Unity
     (`Time.timeScale = 0`); cerrarlo la reanuda. El cronómetro usa
     tiempo escalado, así que el tiempo en pausa no cuenta en
     `timeMs`.

     Los reintentos existen porque si el menú se abre nada más
     arrancar, la escena aún no ha creado la `APIManager` (2-5 s en
     SwiftShader) y Unity descarta los primeros mensajes ("object not
     found"); se reenvía el estado en una ventana de 10 s y en Unity
     `SetPaused` es idempotente, así que los que llegan de más no
     duplican nada. */
  useEffect(() => {
    if (!ready) return;
    /* Ventana larga (10s): en SwiftShader la escena tarda entre 2 y
       5s en crear la APIManager y un intento que llegue antes se
       pierde. Los que lleguen de más son no-ops en Unity. */
    const attempts = [
      0, 250, 500, 1_000, 1_500, 2_000, 3_000, 4_000, 5_000, 6_000,
      8_000, 10_000,
    ].map((delay) =>
      window.setTimeout(
        () => sendToGame("SetPaused", menuOpen ? "1" : "0"),
        delay,
      ),
    );
    return () => attempts.forEach(window.clearTimeout);
  }, [ready, menuOpen]);

  /* Cada cambio de teclas se guarda en localStorage y viaja al
     juego si ya está corriendo (si no, la empuja `pushState`). */
  useEffect(() => {
    saveBindings(bindings);
    if (ready) sendToGame("SetBindings", JSON.stringify(bindings));
  }, [bindings, ready]);

  /* Teclado del menú mientras la partida está lista: la captura de
     teclas manda sobre todo (ESC cancela), y ESC abre el menú de
     pausa cuando está cerrado y lo cierra cuando está abierto —
     el comportamiento clásico del menú de pausa. Sin fullscreen
     automático a propósito: el navegador reserva ESC para salir
     del fullscreen y se comería la tecla. */
  useEffect(() => {
    if (!ready) return;

    const onKey = (event: KeyboardEvent) => {
      if (capturing) {
        event.preventDefault();
        if (event.code === "Escape") {
          setCapturing(null);
          return;
        }
        const { action, index } = capturing;
        /* Intercambio en vez de duplicado: si la tecla ya la usa
           otra acción, esa ranura hereda la tecla desplazada. Así
           no hay dos acciones con la misma tecla y el lander no
           recibe órdenes contradictorias. */
        setBindings((previous) => {
          const next: Bindings = {
            left: [...previous.left],
            right: [...previous.right],
            thrust: [...previous.thrust],
          };
          const displaced = next[action][index];
          if (displaced !== event.code) {
            for (const other of ["left", "right", "thrust"] as const) {
              for (let i = 0; i < next[other].length; i++) {
                if (next[other][i] === event.code) next[other][i] = displaced;
              }
            }
            next[action][index] = event.code;
          }
          return next;
        });
        setCapturing(null);
        return;
      }

      if (event.key === "Escape") {
        setMenuView("root");
        setCapturing(null);
        setMenuOpen((currentlyOpen) => !currentlyOpen);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, menuOpen, capturing]);

  /* ── Carrera multijugador (RACE) ───────────────────────────
     Todo el flujo de la carrera vive aquí y en `lib/race.ts`: el
     menú ocupa la caja mientras no hay `start`, y solo entonces se
     fija el hash (`#mode=race&seed=N`) y arranca Unity con el
     terreno que comparten los dos pilotos. */

  const isRace = backendMode === "race";
  const race = useRace();

  /* Recuento local: el servidor cuenta `landed` de forma
     autoritativa, pero el `progress` que relaya al rival lleva el
     número que pinta el chip. */
  const landingsRef = useRef(0);
  const flightStateRef = useRef<FlightState>("flying");
  /* Última posición leída de la telemetría (para el `progress` que
     va detrás de un aterrizaje, cuando ya no hay evento nuevo). */
  const lastPosRef = useRef({ x: 0, y: 0 });

  /* El seed llega con `start` y solo lo borran REMATCH o salir: en
     el MISMO render en que el servidor lo pone, el boot de Unity
     queda habilitado (y sigue tras `ended`, para que el overlay
     pille el juego detrás). */
  const raceSeed = isRace ? race.seed : null;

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
    };

    window.addEventListener("moonlander:race-start", onRaceStart);
    return () =>
      window.removeEventListener("moonlander:race-start", onRaceStart);
  }, [isRace]);

  /* Telemetría → `progress`, con throttle de ~250 ms (la escena
     emite a 12 Hz; el servidor relaya a 4). Solo en plena carrera
     y con la última lectura de cada tramo: la posición del rival se
     dibuja con poca frecuencia y sobra. */
  useEffect(() => {
    if (!isRace || race.phase !== "racing") return;

    let lastSent = 0;
    let timer: number | null = null;
    let latest: {
      landings: number;
      x: number;
      y: number;
      state: FlightState;
    } | null = null;

    const flush = (payload: {
      landings: number;
      x: number;
      y: number;
      state: FlightState;
    }) => {
      lastSent = Date.now();
      latest = null;
      sendProgress(payload);
    };

    const onTelemetry = (event: Event) => {
      let parsed: { x?: unknown; y?: unknown };

      try {
        parsed = JSON.parse(
          (event as CustomEvent<string>).detail,
        ) as { x?: unknown; y?: unknown };
      } catch {
        return; // JSON ilegible: sin posición nueva, sin frame.
      }

      /* `x`/`y` los añade la telemetría de Unity; si la build vieja
         no los trae, se queda la última buena. */
      if (typeof parsed.x === "number" && Number.isFinite(parsed.x)) {
        lastPosRef.current.x = parsed.x;
      }
      if (typeof parsed.y === "number" && Number.isFinite(parsed.y)) {
        lastPosRef.current.y = parsed.y;
      }

      const payload = {
        landings: landingsRef.current,
        x: lastPosRef.current.x,
        y: lastPosRef.current.y,
        state: flightStateRef.current,
      };

      const now = Date.now();

      if (now - lastSent >= 250) {
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        flush(payload);
        return;
      }

      /* Cola con el último valor del tramo: si los eventos se
         cortan, el temporizador acaba mandando igual la última
         posición buena en vez de perderla. */
      latest = payload;
      if (timer === null) {
        timer = window.setTimeout(
          () => {
            timer = null;
            if (latest) flush(latest);
          },
          250 - (now - lastSent),
        );
      }
    };

    window.addEventListener("moonlander:telemetry", onTelemetry);
    return () => {
      window.removeEventListener("moonlander:telemetry", onTelemetry);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [isRace, race.phase]);

  /* El rival del servidor → la flecha de Unity (`RivalIndicator`,
     auto-creada en modo race). El wrapper ya existente no sirve
     porque apunta a `APIManager`, así que el `SendMessage` tolerante
     se repite aquí. El `state` va tal cual del protocolo (enum en
     inglés): allí es `RivalIndicator` quien lo traduce a
     VOLANDO/ATERRIZADO/EXPLOTADO. */
  useEffect(() => {
    if (!isRace || race.phase !== "racing") return;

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
        }),
      );
    } catch {
      // Sin escena lista todavía: el siguiente frame llegará en <1 s.
    }
  }, [isRace, race.phase, race.rival]);

  /* Montar Unity espera al `start` del servidor en carrera; en los
     demás modos (y tras REMATCH, que suelta el seed) es directo. */
  const bootReady = !isRace || raceSeed !== null;

  /* REMATCH (§5): salir y entrar de nuevo —la sala vieja se cierra
     con `leaveRace` (y con ella el seed, que desmonta Unity) y el
     menú vuelve a ofrecer CREAR/ALEATORIO. */
  const rematch = () => {
    /* La sala y el seed los suelta `leaveRace` (y con el seed,
       Unity); el recuento lo reinicia el effect de carrera nueva. */
    leaveRace();
    /* El menú de pausa puede quedar abierto detrás del overlay. */
    setMenuOpen(false);
    setMenuView("root");
    setCapturing(null);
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
    const modeTimers: number[] = [];

    /* El modo viaja al juego escrito en el hash de la URL, antes de
       arrancar Unity: así no depende de cuándo esté lista la escena.
       En carrera lleva además el seed compartido (`TerrainGenerator`
       lo lee y salta el terreno aleatorio). */
    const writeModeHash = () => {
      const url = new URL(window.location.href);
      url.hash =
        isRace && raceSeed !== null
          ? `mode=race&seed=${raceSeed}`
          : `mode=${backendMode}`;
      history.replaceState(null, "", url);
    };

    const clearModeHash = () => {
      const url = new URL(window.location.href);
      if (url.hash.includes("mode=")) {
        url.hash = "";
        history.replaceState(null, "", url);
      }
    };

    writeModeHash();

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
        setError(message || "El runtime de Unity se detuvo.");
      }
    };
    window.addEventListener("error", onRuntimeError);

    const boot = async () => {
      try {        const canvas = canvasRef.current;
        if (!canvas) return;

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
              reject(new Error("No se pudo cargar el loader de Unity."));
            document.body.appendChild(script);
          });

        await loadScript();
        if (cancelled) return;

        if (typeof window.createUnityInstance !== "function") {
          throw new Error("Unity no expuso createUnityInstance.");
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

        /* Refuerzo del hash: si la escena ya está corriendo, la
           `APIManager` recibe el modo y los bindings por mensaje
           directo. En cuanto se resuelve `createUnityInstance` la
           escena aún no ha creado el objeto (Unity contesta "object
           not found"), así que se reintenta pasado un segundo; si
           aun así no llega, del modo decide el hash, que sigue en
           la URL. */
        const pushState = () => {
          if (cancelled) return;
          try {
            instance.SendMessage("APIManager", "SetMode", backendMode);
            instance.SendMessage(
              "APIManager",
              "SetBindings",
              JSON.stringify(bindingsRef.current),
            );
            instance.SendMessage(
              "APIManager",
              "SetPaused",
              menuRef.current ? "1" : "0",
            );
          } catch {
            // Sin escena lista: el hash es el respaldo del modo.
          }
        };
        modeTimers.push(window.setTimeout(pushState, 1_200));
        modeTimers.push(window.setTimeout(pushState, 3_500));
        modeTimers.push(window.setTimeout(pushState, 6_000));
        modeTimers.push(window.setTimeout(pushState, 9_000));
      } catch (err) {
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
          setError(detail || "No se pudo iniciar Unity.");
        }
      }
    };

    boot();

    return () => {
      cancelled = true;
      window.removeEventListener("error", onRuntimeError);
      clearModeHash();
      modeTimers.forEach((t) => window.clearTimeout(t));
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
    sendToGame("Restart", "");
  };

  const closeMenu = () => {
    setMenuView("root");
    setCapturing(null);
    setMenuOpen(false);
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

  const resetBindings = () => {
    setCapturing(null);
    setBindings({
      left: [...DEFAULT_BINDINGS.left],
      right: [...DEFAULT_BINDINGS.right],
      thrust: [...DEFAULT_BINDINGS.thrust],
    });
  };

  const bindingRows: { action: BindingAction; label: string; hint: string }[] = [
    { action: "left", label: "ROTATE LEFT", hint: "YAW COUNTER-CLOCKWISE" },
    { action: "right", label: "ROTATE RIGHT", hint: "YAW CLOCKWISE" },
    { action: "thrust", label: "THRUST", hint: "FIRE MAIN ENGINE" },
  ];

  return (
    <section
      ref={sectionRef}
      aria-label={`Lunar Lander — ${title}`}
      className={
        isFull
          ? "game-screen game-screen--full fixed inset-0 z-[60] flex items-center justify-center bg-void"
          : "game-screen mx-auto flex w-full max-w-6xl flex-col items-center gap-2 px-3 pt-4 pb-10 sm:px-8 sm:pt-8"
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
            MENU
          </button>
        </div>
      )}

      <div className="game-screen__crt relative overflow-hidden border border-neon/50 bg-black shadow-[0_0_24px_var(--glow-soft)]">
        {/* Pantalla completa, en la esquina de la caja como en un
            reproductor de vídeo. Por encima del juego y de la carga,
            por debajo de la pausa y del resultado (z-10). */}
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFull ? "Exit fullscreen" : "Fullscreen"}
          aria-keyshortcuts="F"
          aria-pressed={isFull}
          title={isFull ? "Exit fullscreen (F)" : "Fullscreen (F)"}
          className="game-screen__full absolute right-2 top-2 z-[5] grid h-11 w-11 cursor-pointer place-items-center border border-vector-line bg-void/70 text-vector transition-colors hover:border-neon hover:text-neon"
        >
          {isFull ? (
            <Minimize2 size={20} strokeWidth={2} aria-hidden />
          ) : (
            <Maximize2 size={20} strokeWidth={2} aria-hidden />
          )}
        </button>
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
        {ready && telemetryLive && <GameInstruments />}

        {/* Marcador del rival, solo en carrera y hasta que llegue el
            overlay de resultado (también z-10). */}
        {isRace && race.phase === "racing" && race.rival && (
          <RaceChip rival={race.rival} />
        )}

        {/* Controles táctiles para móvil: botones o joystick según lo
            elegido en OPTIONS. */}
        {showTouch && (
          <TouchControls
            layout={touchLayout}
            suspended={
              menuOpen || result !== null || race.phase === "ended"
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
                <p className="hud blink text-neon">INITIALIZING MODULE</p>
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
                  PREPARING FLIGHT DECK
                </p>
              </>
            ) : (
              <>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress * 100)}
                  aria-label="Loading"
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
            <p className="hud text-red-400">MODULE FAULT</p>
            <p className="hud max-w-[62ch] text-[0.8rem] leading-relaxed break-words text-vector-dim">
              {error}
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
              RETRY — CLEAR CACHE
            </button>
          </div>
        )}

        {/* Pausa: congela la partida mientras está abierto
            (`SetPaused`). Solo CONTINUE: salir y los controles están
            en la barra de abajo. La vista de controles (rebind de
            teclas) se abre con CONTROLS. */}
        {menuOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Game menu"
            className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto bg-void/90 p-4"
          >
            <div className="wire glow-ring my-auto max-h-[90%] w-full max-w-md overflow-y-auto bg-void px-5 py-5 sm:px-6 sm:py-6">
              {menuView === "root" ? (
                <div className="space-y-4">
                  <p className="hud text-center text-vector">PAUSED</p>
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={closeMenu}
                      className="hud w-full cursor-pointer border-2 border-neon bg-neon py-2.5 font-semibold text-void transition-colors hover:bg-void hover:text-neon"
                    >
                      CONTINUE
                    </button>
                    <button
                      type="button"
                      onClick={() => setMenuView("options")}
                      className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector transition-colors hover:border-neon hover:text-neon"
                    >
                      CONTROLS
                    </button>
                    {isFull && (
                      <>
                        <button
                          type="button"
                          onClick={exitToMenu}
                          className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector-dim transition-colors hover:border-neon hover:text-neon"
                        >
                          EXIT TO MENU
                        </button>
                      </>
                    )}
                  </div>
                  <p className="hud text-center text-[0.65rem] text-vector-mid">
                    ESC TO CLOSE
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-center">
                    <p className="hud text-vector">CONTROLS</p>
                    <p className="hud mt-1 text-[0.65rem] tracking-widest text-vector-mid">
                      KEYS, TOUCH & LAYOUT
                    </p>
                  </div>

                  <div className="divide-y divide-vector-line border-y border-vector-line">
                    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <div className="min-w-0 sm:shrink-0">
                        <p className="hud text-[0.7rem] text-vector">
                          TOUCH CONTROLS
                        </p>
                        <p className="hud mt-1 text-[0.65rem] tracking-widest text-vector-mid">
                          ON-SCREEN FLYING
                        </p>
                      </div>
                      <span className="flex flex-wrap gap-2 sm:justify-end">
                        {(
                          [
                            ["auto", "AUTO"],
                            ["on", "ON"],
                            ["off", "OFF"],
                          ] as const
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setTouchMode(value)}
                            aria-label={`Touch controls ${label}`}
                            aria-pressed={touchMode === value}
                            className={`hud-chip min-w-[3.5rem] cursor-pointer border px-2.5 py-1.5 text-center transition-colors ${
                              touchMode === value
                                ? "border-neon bg-neon/10 text-neon"
                                : "border-vector-line bg-void text-vector hover:border-neon hover:text-neon"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <div className="min-w-0 sm:shrink-0">
                        <p className="hud text-[0.7rem] text-vector">
                          TOUCH LAYOUT
                        </p>
                        <p className="hud mt-1 text-[0.65rem] tracking-widest text-vector-mid">
                          BUTTONS OR STICK
                        </p>
                      </div>
                      <span className="flex flex-wrap gap-2 sm:justify-end">
                        {(
                          [
                            ["buttons", "◀ ▶ ▲"],
                            ["stick", "STICK+▲"],
                          ] as const
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setTouchLayout(value)}
                            aria-label={`Touch layout ${label}`}
                            aria-pressed={touchLayout === value}
                            className={`hud-chip min-w-[3.5rem] cursor-pointer border px-2.5 py-1.5 text-center transition-colors ${
                              touchLayout === value
                                ? "border-neon bg-neon/10 text-neon"
                                : "border-vector-line bg-void text-vector hover:border-neon hover:text-neon"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </span>
                    </div>
                  </div>

                  <div className="text-center">
                    <p className="hud text-vector">KEY BINDINGS</p>
                    <p className="hud mt-1 text-[0.65rem] tracking-widest text-vector-mid">
                      REMAP YOUR CONTROLS
                    </p>
                  </div>

                  <div className="divide-y divide-vector-line border-y border-vector-line">
                    {bindingRows.map(({ action, label, hint }) => (
                      <div
                        key={action}
                        className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      >
                        <div className="min-w-0 sm:shrink-0">
                          <p className="hud text-[0.7rem] text-vector">{label}</p>
                          <p className="hud mt-1 text-[0.65rem] tracking-widest text-vector-mid">
                            {hint}
                          </p>
                        </div>
                        <span className="flex flex-wrap gap-2 sm:justify-end">
                          {bindings[action].map((code, index) => {
                            const isCapturing =
                              capturing?.action === action &&
                              capturing.index === index;
                            return (
                              <button
                                key={`${action}-${index}`}
                                type="button"
                                onClick={() => setCapturing({ action, index })}
                                aria-label={`Rebind ${label} slot ${index + 1}, currently ${keyLabel(code)}`}
                                className={`hud-chip min-w-[3.5rem] cursor-pointer border px-2.5 py-1.5 text-center transition-colors ${
                                  isCapturing
                                    ? "blink border-neon bg-neon/10 text-neon"
                                    : "border-vector-line bg-void text-vector hover:border-neon hover:text-neon"
                                }`}
                              >
                                {isCapturing
                                  ? "PRESS…"
                                  : keyLabel(code) || "—"}
                              </button>
                            );
                          })}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="hud text-center text-[0.65rem] leading-relaxed tracking-widest text-vector-mid">
                    CLICK A KEY, THEN PRESS THE NEW ONE
                    <br />
                    DUPLICATES SWAP · ESC CANCELS
                  </p>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={resetBindings}
                      className="hud flex-1 cursor-pointer border border-vector-line py-2 text-vector-dim transition-colors hover:border-neon hover:text-neon"
                    >
                      RESET
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCapturing(null);
                        setMenuView("root");
                      }}
                      className="hud flex-1 cursor-pointer border-2 border-neon bg-neon py-2 font-semibold text-void transition-colors hover:bg-void hover:text-neon"
                    >
                      BACK
                    </button>
                  </div>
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
            aria-label="Match result"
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
                  {result.title}
                </p>
                {result.subtitle && (
                  <p className="hud text-[0.7rem] leading-relaxed tracking-widest text-vector-mid">
                    {result.subtitle}
                  </p>
                )}

                {/* Puntuaje de la partida: en vuelo siempre es 0, así
                    que el HUD ya no lo enseña y sale aquí al aterrizar. */}
                {result.outcome === "success" && (
                  <p className="hud text-2xl font-semibold tracking-widest text-neon">
                    {result.points.toLocaleString("en-US")}
                    <span className="ml-2 text-[0.7rem] text-vector-mid">
                      PTS
                    </span>
                  </p>
                )}

                {unlocked.length > 0 && (
                  <div className="border-y border-vector-line py-3">
                    <p className="hud text-[0.65rem] tracking-widest text-neon">
                      ACHIEVEMENTS UNLOCKED
                    </p>
                    <ul className="hud mt-2 space-y-1 text-[0.7rem] tracking-widest text-vector">
                      {unlocked.map((item) => (
                        <li key={`${item.code}-${item.tier}`}>
                          {item.code} · TIER {item.tier}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="hud text-[0.65rem] tracking-widest text-vector-mid">
                  {sync === "saving" && "SYNCING…"}
                  {sync === "saved" && "SYNCED ✓"}
                  {sync === "auth" && "NOT SIGNED IN — GOING TO LOGIN…"}
                  {sync === "guest" && "GUEST — SCORE NOT SAVED"}
                  {sync === "error" && "NOT SAVED — NO CONNECTION"}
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
                      RETRY
                    </button>
                  )}
                  {sync === "guest" && (
                    <button
                      type="button"
                      onClick={() => router.push("/signin?next=/game")}
                      className="hud w-full cursor-pointer border border-neon py-2.5 text-neon transition-colors hover:bg-neon hover:text-void"
                    >
                      SIGN IN TO SAVE SCORES
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={exitToMenu}
                    className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector-dim transition-colors hover:border-neon hover:text-neon"
                  >
                    EXIT TO MENU
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Overlay de fin de carrera: lo pinta la web por encima del
            juego y del modal de resultado (mismo z-10, pero va después
            en el DOM, así que gana). El motivo lo manda el árbitro. */}
        {isRace && race.phase === "ended" && race.result && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Race result"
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
                  {race.result.result === "win"
                    ? "YOU WIN"
                    : race.result.result === "lose"
                      ? "RIVAL WINS"
                      : "DRAW"}
                </p>

                {race.result.reason && (
                  <p className="hud text-[0.7rem] leading-relaxed tracking-widest text-vector-mid">
                    {race.result.reason}
                  </p>
                )}

                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={rematch}
                    className="hud w-full cursor-pointer border-2 border-neon bg-neon py-2.5 font-semibold text-void transition-colors hover:bg-void hover:text-neon"
                  >
                    REMATCH
                  </button>
                  <button
                    type="button"
                    onClick={exitToMenu}
                    className="hud w-full cursor-pointer border border-vector-line py-2.5 text-vector-dim transition-colors hover:border-neon hover:text-neon"
                  >
                    EXIT TO MENU
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Controles, debajo de la caja: qué tecla hace cada cosa, con las
          teclas que tenga puestas el jugador (se cambian en la pausa →
          CONTROLS). En un aparato táctil no salen: ahí están los botones
          de la pantalla. En pantalla completa tampoco. */}
      {!isFull && !isTouchDevice && (
        <dl className="game-screen__bar flex flex-wrap items-center justify-center gap-x-6 gap-y-3 pt-2">
          {[
            /* Girar va junto: cada juego de teclas, izquierda y derecha
               seguidas (← → y A D). */
            {
              sets: bindings.left.map((code, i) => [code, bindings.right[i]]),
              label: "ROTATE",
            },
            { sets: bindings.thrust.map((code) => [code]), label: "THRUST" },
            { sets: [["Escape"]], label: "PAUSE" },
            { sets: [["KeyF"]], label: "FULLSCREEN" },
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
