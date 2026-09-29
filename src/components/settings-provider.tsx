"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  isEyeLook,
  isEyeShape,
  type EyeLook,
  type EyeShape,
} from "@/data/eye";
import { defaultTheme, isThemeId, type ThemeId } from "@/data/themes";
import {
  EYE_LOOK_KEY,
  EYE_SHAPE_KEY,
  FULL_MOTION,
  MOTION_KEY,
  REDUCED_MOTION,
  THEME_KEY,
} from "@/lib/settings";

type Settings = {
  theme: ThemeId;
  reduceMotion: boolean;
  eyeShape: EyeShape;
  eyeLook: EyeLook;
};

type SettingsContextValue = Settings & {
  setTheme: (theme: ThemeId) => void;
  setReduceMotion: (value: boolean) => void;
  setEyeShape: (shape: EyeShape) => void;
  setEyeLook: (look: EyeLook) => void;
  reset: () => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

const motionQuery = "(prefers-reduced-motion: reduce)";

/** Los valores con los que arranca todo, y los que RESET DEFAULTS restaura.
    Forma y ojos se fijan aquí y no se tocan: el servidor no tiene
    localStorage, así que el snapshot de hidratación tiene que coincidir con lo
    que el cliente leerá en el primer render o el SVG se hydrataría distinto. */
const defaults: Settings = {
  theme: defaultTheme,
  reduceMotion: false,
  eyeShape: "Ball",
  eyeLook: "Slant",
};

/** Lo que ve el servidor: sin acceso a localStorage ni a matchMedia. */
const serverSettings: Settings = { ...defaults };

const listeners = new Set<() => void>();

// Caché del snapshot: useSyncExternalStore exige una referencia estable mientras
// nada haya cambiado, así que solo se relee de localStorage tras una escritura.
let snapshot: Settings | null = null;

function prefersReducedMotion() {
  return window.matchMedia(motionQuery).matches;
}

/** Una preferencia guardada siempre gana sobre la del sistema. */
function readStoredSettings(): Settings {
  const settings: Settings = {
    ...defaults,
    reduceMotion: prefersReducedMotion(),
  };

  try {
    const theme = window.localStorage.getItem(THEME_KEY);
    if (isThemeId(theme)) settings.theme = theme;

    const motion = window.localStorage.getItem(MOTION_KEY);
    if (motion === REDUCED_MOTION) settings.reduceMotion = true;
    if (motion === FULL_MOTION) settings.reduceMotion = false;

    const shape = window.localStorage.getItem(EYE_SHAPE_KEY);
    if (isEyeShape(shape)) settings.eyeShape = shape;

    const look = window.localStorage.getItem(EYE_LOOK_KEY);
    if (isEyeLook(look)) settings.eyeLook = look;
  } catch {
    // Almacenamiento no disponible (modo privado): valores por defecto.
  }

  return settings;
}

function getSnapshot(): Settings {
  snapshot ??= readStoredSettings();
  return snapshot;
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function commit(settings: Settings) {
  snapshot = settings;

  const root = document.documentElement;
  root.setAttribute("data-theme", settings.theme);

  if (settings.reduceMotion) {
    root.setAttribute("data-motion", REDUCED_MOTION);
  } else {
    root.removeAttribute("data-motion");
  }

  try {
    window.localStorage.setItem(THEME_KEY, settings.theme);
    window.localStorage.setItem(
      MOTION_KEY,
      settings.reduceMotion ? REDUCED_MOTION : FULL_MOTION,
    );
    window.localStorage.setItem(EYE_SHAPE_KEY, settings.eyeShape);
    window.localStorage.setItem(EYE_LOOK_KEY, settings.eyeLook);
  } catch {
    // Sin persistencia: el ajuste sigue activo solo en esta pestaña.
  }

  for (const listener of listeners) listener();
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const settings = useSyncExternalStore(subscribe, getSnapshot, () => serverSettings);

  const setTheme = useCallback((theme: ThemeId) => {
    commit({ ...getSnapshot(), theme });
  }, []);

  const setReduceMotion = useCallback((value: boolean) => {
    commit({ ...getSnapshot(), reduceMotion: value });
  }, []);

  const setEyeShape = useCallback((eyeShape: EyeShape) => {
    commit({ ...getSnapshot(), eyeShape });
  }, []);

  const setEyeLook = useCallback((eyeLook: EyeLook) => {
    commit({ ...getSnapshot(), eyeLook });
  }, []);

  const reset = useCallback(() => {
    commit({
      ...defaults,
      reduceMotion: prefersReducedMotion(),
    });
  }, []);

  const value = useMemo(
    () => ({
      ...settings,
      setTheme,
      setReduceMotion,
      setEyeShape,
      setEyeLook,
      reset,
    }),
    [settings, setTheme, setReduceMotion, setEyeShape, setEyeLook, reset],
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);

  if (!context) {
    throw new Error("useSettings debe usarse dentro de <SettingsProvider>");
  }

  return context;
}
