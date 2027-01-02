"use client";

import { useSyncExternalStore } from "react";

/* ── Controles del juego ─────────────────────────────────────
   Teclas (bindings) y controles táctiles, guardados en este
   navegador (`localStorage`). Los usan el menú de pausa del juego y
   la página de ajustes, que comparten el mismo `ControlsPanel`: lo
   que se cambia en un sitio sale en el otro.

   Las teclas se capturan con `event.code` (tecla física,
   independiente del layout) y viajan a Unity por
   `SendMessage("SetBindings", json)` — Unity las aplica en
   `LanderController`. */

export type BindingAction = "left" | "right" | "thrust";
export type Bindings = Record<BindingAction, string[]>;
export type TouchLayout = "buttons" | "stick";

export const BINDING_ACTIONS: readonly BindingAction[] = [
  "left",
  "right",
  "thrust",
];

export const DEFAULT_BINDINGS: Bindings = {
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  thrust: ["Space", "ArrowUp", "KeyW"],
};

const BINDINGS_STORAGE = "moonlander.bindings";
const TOUCH_LAYOUT_STORAGE = "moonlander.touch-layout";

/** Teclas que se dejan asignar: las que Unity sabe traducir
    (`APIManager.ControlFor`, §docs/UNITY.md) menos la S, que no hace
    nada con las teclas de siempre y solo confundía. */
const SUPPORTED_CODES = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
  "KeyW",
  "KeyA",
  "KeyD",
]);

/** ¿La entiende el juego? Las demás no se dejan asignar: Unity no
    sabría qué hacer con ellas y al recargar se perderían. */
export function isSupportedKey(code: string): boolean {
  return SUPPORTED_CODES.has(code);
}

const KEY_LABELS: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Space: "SPACE",
  Escape: "ESC",
};

export function keyLabel(code: string): string {
  return KEY_LABELS[code] ?? code.replace(/^Key/, "").replace(/^Digit/, "");
}

function copyBindings(bindings: Bindings): Bindings {
  return {
    left: [...bindings.left],
    right: [...bindings.right],
    thrust: [...bindings.thrust],
  };
}

/* Lo escrito en esta pestaña manda: si `localStorage` está lleno o
   bloqueado, el cambio vive igual mientras dure la página. */
const written = new Map<string, string>();

function read(key: string): string | null {
  if (written.has(key)) return written.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parseBindings(raw: string | null): Bindings {
  try {
    if (!raw) return copyBindings(DEFAULT_BINDINGS);
    const saved = JSON.parse(raw) as Partial<Bindings>;
    const merged = copyBindings(DEFAULT_BINDINGS);
    for (const action of BINDING_ACTIONS) {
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
    return copyBindings(DEFAULT_BINDINGS);
  }
}

type Snapshot = {
  bindings: Bindings;
  touchLayout: TouchLayout;
};

const SERVER_SNAPSHOT: Snapshot = {
  bindings: DEFAULT_BINDINGS,
  touchLayout: "buttons",
};

/* `useSyncExternalStore` pide la misma referencia mientras no cambie
   nada: se guarda el último resultado junto al texto del que salió. */
let cache: { raw: string; value: Snapshot } | null = null;

function getSnapshot(): Snapshot {
  const rawBindings = read(BINDINGS_STORAGE);
  const rawLayout = read(TOUCH_LAYOUT_STORAGE);
  const raw = JSON.stringify([rawBindings, rawLayout]);
  if (cache?.raw === raw) return cache.value;
  const value: Snapshot = {
    bindings: parseBindings(rawBindings),
    touchLayout: rawLayout === "stick" ? "stick" : "buttons",
  };
  cache = { raw, value };
  return value;
}

const getServerSnapshot = () => SERVER_SNAPSHOT;

const listeners = new Set<() => void>();

/* Avisa a este documento (`listeners`) y a las otras pestañas (el
   evento `storage`, que el navegador manda solo). */
function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith("moonlander.")) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function store(key: string, value: string): void {
  written.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // localStorage lleno o bloqueado: vive en esta pestaña (`written`).
  }
  listeners.forEach((listener) => listener());
}

/** Pone `code` en la ranura `index` de `action`. Intercambio en vez de
    duplicado: si la tecla ya la usa otra ranura, esa hereda la tecla
    desplazada. Así no hay dos acciones con la misma tecla y el lander
    no recibe órdenes contradictorias. */
export function assignKey(
  previous: Bindings,
  action: BindingAction,
  index: number,
  code: string,
): Bindings {
  const next = copyBindings(previous);
  const displaced = next[action][index];
  if (displaced === code) return next;
  for (const other of BINDING_ACTIONS) {
    for (let i = 0; i < next[other].length; i++) {
      if (next[other][i] === code) next[other][i] = displaced;
    }
  }
  next[action][index] = code;
  return next;
}

export type GameControls = {
  bindings: Bindings;
  setKey: (action: BindingAction, index: number, code: string) => void;
  resetBindings: () => void;
  touchLayout: TouchLayout;
  setTouchLayout: (layout: TouchLayout) => void;
};

const setKey = (action: BindingAction, index: number, code: string) =>
  store(
    BINDINGS_STORAGE,
    JSON.stringify(assignKey(getSnapshot().bindings, action, index, code)),
  );

const resetBindings = () =>
  store(BINDINGS_STORAGE, JSON.stringify(DEFAULT_BINDINGS));

const setTouchLayout = (layout: TouchLayout) =>
  store(TOUCH_LAYOUT_STORAGE, layout);

/** Estado de los controles, leído de lo guardado. En el servidor (y en
    el primer pintado del navegador, para que coincidan) son los
    valores por defecto. Si el juego y los ajustes estuvieran montados
    a la vez, los dos ven el mismo valor. */
export function useGameControls(): GameControls {
  const { bindings, touchLayout } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  return {
    bindings,
    setKey,
    resetBindings,
    touchLayout,
    setTouchLayout,
  };
}

/* ── ¿Aparato táctil? ─────────────────────────────────────────
   Si el puntero principal es un dedo (móvil, tablet) salen siempre los
   botones del juego en pantalla: sin ellos no habría forma de jugar, así
   que no se pueden apagar. Con ratón o trackpad no salen nunca, aunque la
   pantalla también sea táctil (portátiles con pantalla táctil). En el
   servidor es `false`; el navegador lo corrige al montar. */
const COARSE_POINTER = "(pointer: coarse)";

function subscribeTouch(onChange: () => void) {
  const query = window.matchMedia(COARSE_POINTER);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function detectTouch(): boolean {
  return window.matchMedia(COARSE_POINTER).matches;
}

export function useIsTouchDevice(): boolean {
  return useSyncExternalStore(subscribeTouch, detectTouch, () => false);
}
