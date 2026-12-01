"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { isEyeLook, isEyeShape, type EyeLook, type EyeShape } from "@/data/eye";
import { defaultTheme, isThemeId, type ThemeId } from "@/data/themes";
import { useAuth } from "@/components/auth/auth-provider";
import {
  decodeSettings,
  encodeSettings,
  FULL_MOTION,
  REDUCED_MOTION,
  SETTINGS_KEY,
  type StoredSettings,
} from "@/lib/settings";

type Settings = {
  theme: ThemeId;
  avatarColor: ThemeId;
  reduceMotion: boolean;
  eyeShape: EyeShape;
  eyeLook: EyeLook;
};

/** De dónde sale lo que hay en pantalla ahora mismo. */
export type SettingsSync = "local" | "saving" | "synced" | "error";

type SettingsContextValue = Settings & {
  setTheme: (theme: ThemeId) => void;
  setReduceMotion: (value: boolean) => void;
  setEyeShape: (shape: EyeShape) => void;
  setEyeLook: (look: EyeLook) => void;
  setAvatarDraft: (shape: EyeShape, eyes: EyeLook, color: ThemeId) => void;
  saveAvatarDraft: () => void;
  restoreAvatarDraft: (shape: EyeShape, eyes: EyeLook, color: ThemeId) => void;
  reset: () => void;
  sync: SettingsSync;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

const motionQuery = "(prefers-reduced-motion: reduce)";

/** Los valores con los que arranca todo, y los que RESET DEFAULTS restaura.
    Forma y ojos se fijan aquí y no se tocan: el servidor no puede leer ni
    la cookie ni el backend, así que el snapshot de hidratación tiene que
    coincidir con lo que el cliente leerá en el primer render o el SVG se
    hydrataría distinto. */
const defaults: Settings = {
  theme: defaultTheme,
  avatarColor: "mono",
  reduceMotion: false,
  eyeShape: "Cube",
  eyeLook: "Slant",
};

/** Lo que ve el servidor: sin acceso a la cookie ni a matchMedia. */
const serverSettings: Settings = { ...defaults };

const listeners = new Set<() => void>();

// Caché del snapshot: useSyncExternalStore exige una referencia estable mientras
// nada haya cambiado, así que solo se relee la cookie tras una escritura.
let snapshot: Settings | null = null;

/* ══ DÓNDE VIVEN LOS AJUSTES ═════════════════════════════════

   El backend es la verdad. La fila `profiles` de la cuenta, con `theme`,
   `avatar_shape` y `avatar_eyes`: eso es lo que sobrevive al navegador y
   lo que sigue a la persona a otro equipo. Todo cambio con sesión
   abierta viaja por `PATCH /api/auth/settings`.

   Y no queda ni un `localStorage`. Antes lo había, y su trabajo real no
   era guardar nada: era que el color saliera bien en el primer fotograma.
   El `data-theme` del `<html>` lo pone un script que corre antes de
   hidratar, y un script así no puede preguntar nada a nadie —no hay token,
   ni fetch, ni servidor—, solo puede leer algo que ya esté en el
   documento. Por eso eso es ahora la cookie `ll.settings`: legible por
   JavaScript, escrita junto al DOM en cada cambio y leída por ese script.

   La cookie no es una segunda verdad. Con cuenta manda el backend y la
   cookie se limita a llevar la última respuesta al siguiente pintado; sin
   cuenta es el único sitio donde pueden vivir, porque no hay fila
   `profiles` donde guardarlos. Es pública a propósito —no puede ser de
   otro modo— y lleva dentro lo mismo que ya lo era: un color y el nombre
   de una forma.

   `reduceMotion` va con ellos, y es lo que decidió el backend al dejar
   ese campo fuera de la fila: es una preferencia de esta máquina —
   siéntate mal a los dos lados no quieres el contenido quieto y el
   contraste bajo—. */

/* Lo que el backend tiene guardado de esta cuenta. El diff de cada
   cambio se mide contra esto, no contra el estado anterior: por eso
   `null` —una cuenta que nunca eligió— significa "no hay nada con lo
   que comparar" y el primer cambio manda los tres campos. */
let saved: { theme: ThemeId; avatar: { shape: EyeShape; eyes: EyeLook; color: ThemeId } } | null = null;

/* Hay sesión, que no es lo mismo que haya ajustes guardados. Una cuenta
   recién creada tiene `saved` a `null` —nunca eligió nada— y aun así sus
   cambios tienen que viajar: sin esto, el primer ajuste de alguien que
   acaba de darse de alta se quedaría solo en este navegador, que es
   exactamente el fallo que esto viene a arreglar. */
let signedIn = false;

/* Un cambio hecho aquí que el backend todavía no ha confirmado. En
   mientras, su respuesta no puede pisar lo que hay en pantalla: sería
   tirar la elección de alguien porque un GET había llegado un segundo
   tarde. */
let dirty = false;

let sync: SettingsSync = "local";

function prefersReducedMotion() {
  return window.matchMedia(motionQuery).matches;
}

/**
 * Lo guardado, sobre los valores por defecto.
 *
 * El movimiento es el único que tiene dos fuentes: si no está escrito se
 * pregunta al sistema, que es la pregunta correcta para alguien que nunca
 * lo ha tocado. Los otros tres sí tienen un valor por defecto fijo,
 * porque son una elección y no una accesibilidad.
 */
/** Lo guardado en `localStorage`, dueño incluido, o `null`. */
function readStored(): StoredSettings | null {
  try {
    return decodeSettings(window.localStorage.getItem(SETTINGS_KEY));
  } catch {
    // Almacenamiento no disponible (modo privado): no hay nada guardado.
    return null;
  }
}

/**
 * Lo que hay en el navegador, sobre los valores por defecto.
 *
 * El movimiento es el único que tiene dos fuentes: si no está escrito se
 * pregunta al sistema, que es la pregunta correcta para alguien que nunca
 * lo ha tocado. Los otros tres sí tienen un valor por defecto fijo,
 * porque son una elección y no una accesibilidad.
 *
 * OJO: aquí no se mira de quién es lo guardado. Solo dice qué hay escrito,
 * no si es de esta persona, y por eso solo puede ser el valor con el que
 * arranca la página. La pregunta "¿esto es mío?" se hace cuando la
 * sesión responde, que es cuando por fin hay un `id` con el que
 * compararlo —ver `owner`—.
 */
function readStoredSettings(): Settings {
  const stored = readStored();

  if (!stored) {
    return { ...defaults, reduceMotion: prefersReducedMotion() };
  }

  return {
    theme: isThemeId(stored.theme) ? stored.theme : defaults.theme,
    avatarColor: isThemeId(stored.avatarColor) ? stored.avatarColor : defaults.avatarColor,
    reduceMotion: stored.motion === REDUCED_MOTION,
    eyeShape: isEyeShape(stored.shape) ? stored.shape : defaults.eyeShape,
    eyeLook: isEyeLook(stored.eyes) ? stored.eyes : defaults.eyeLook,
  };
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

function announce(): void {
  for (const listener of listeners) listener();
}

/**
 * Lo que hay en pantalla, escrito donde el primer pintado lo va a leer,
 * y el aviso a React. Siempre en ese orden.
 *
 * El dueño va como parámetro y no se deduce de nada, porque hay tres
 * caminos distintos hacia aquí y cada uno tiene un dueño: un cambio de
 * esta pestaña, la respuesta del backend para quien ha entrado, y el
 * borrado al cerrar sesión. Y hay un cuarto camino —volver a los valores
 * por defecto sin sesión— que no escribe nada en `localStorage`, porque
 * lo que hay ahí era de alguien y este navegador ya no tiene a nadie.
 */
function apply(next: Settings, owner: string | null): void {
  snapshot = next;

  /* `localStorage` es lo que lee el script del primer pintado, así que
     tiene que estar al día en el mismo momento que el DOM. Sin esto,
     recargar en el mismo frame en que se cambia el color abriría la
     página en el color anterior. */
  if (owner) {
    try {
      window.localStorage.setItem(
        SETTINGS_KEY,
        encodeSettings({
          owner,
          theme: next.theme,
          avatarColor: next.avatarColor,
          motion: next.reduceMotion ? REDUCED_MOTION : FULL_MOTION,
          shape: next.eyeShape,
          eyes: next.eyeLook,
        }),
      );
    } catch {
      // Sin persistencia: el ajuste sigue activo solo en esta pestaña.
    }
  }

  const root = document.documentElement;
  root.setAttribute("data-theme", next.theme);

  if (next.reduceMotion) {
    root.setAttribute("data-motion", REDUCED_MOTION);
  } else {
    root.removeAttribute("data-motion");
  }

  announce();
}

function setSync(next: SettingsSync): void {
  if (sync === next) return;
  sync = next;
  announce();
}

/** Lo que hay que mandarle al backend, o nada si ya lo tiene. */
function pending(): { theme?: ThemeId; avatar?: { shape: EyeShape; eyes: EyeLook; color: ThemeId } } {
  const now = getSnapshot();
  const body: { theme?: ThemeId; avatar?: { shape: EyeShape; eyes: EyeLook; color: ThemeId } } = {};

  if (!saved || saved.theme !== now.theme) body.theme = now.theme;

  if (
    !saved ||
    saved.avatar.shape !== now.eyeShape ||
    saved.avatar.eyes !== now.eyeLook ||
    saved.avatar.color !== now.avatarColor
  ) {
    body.avatar = { shape: now.eyeShape, eyes: now.eyeLook, color: now.avatarColor };
  }

  return body;
}

/* ── el envío ─────────────────────────────────────────────────

   Un PATCH por rato de cambios, no uno por clic. Recorrer los siete
   colores o las doce formas son veinte cambios en dos segundos que
   salen con el mismo resultado: sin retardo serían veinte peticiones
   para escribir una fila. Con retardo sale solo la última, que es la
   que el usuario quiere ver guardada.

   Y nunca dos en vuelo a la vez. El backend fusiona por campo y no por
   petición, así que dos PATCH que se cruzan pueden llegar en orden
   contrario y dejar puesto el color que se eligió primero. */
let timer: ReturnType<typeof setTimeout> | undefined;
let sending = false;

async function send(): Promise<void> {
  const body = pending();

  if (body.theme === undefined && body.avatar === undefined) {
    return;
  }

  sending = true;
  setSync("saving");

  try {
    const response = await fetch("/api/auth/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) throw new Error(String(response.status));

    const answer = (await response.json()) as {
      theme?: unknown;
      avatar?: { shape?: unknown; eyes?: unknown; color?: unknown } | null;
    };

    /* Se guarda lo que el backend DIJO, no lo que se mandó: la fila
       entera, ya fusionada con lo que no se envió. Guardar lo enviado
       dejaría el diff comparando contra media verdad y volvería a
       mandar lo que ya estaba bien. */
    const theme = answer.theme;
    const shape = answer.avatar?.shape;
    const eyes = answer.avatar?.eyes;
    const color = answer.avatar?.color;

    if (isThemeId(theme) && isEyeShape(shape) && isEyeLook(eyes)) {
      saved = { theme, avatar: { shape, eyes, color: isThemeId(color) ? color : "mono" } };
      dirty = false;
    }

    setSync("synced");
  } catch {
    /* El valor se queda puesto. Deshacer el color que alguien acaba de
       elegir porque la red falló es peor que no haberlo guardado: lo
       que no se ve no se pierde, pero lo que desaparece solo porque
       hubo un 503 sí. El panel lo dice, y el siguiente cambio reintenta
       con el diff entero. */
    setSync("error");
  } finally {
    sending = false;

    /* Alguien cambió algo mientras este andaba andaba en vuelo. */    const rest = pending();

    if (signedIn && (rest.theme !== undefined || rest.avatar !== undefined)) {
      schedule();
    }
  }
}

function schedule(): void {
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(() => {
    /* Al dispararse, no al pulsarse. Entre las dos cosas puede haberse
       cerrado la sesión —el propio logout es una navegación— y mandar
       ahora sería escribir los ajustes de una cuenta en una fila que ya
       no le pertenece. */
    if (!sending && signedIn) void send();
  }, 600);
}

/**
 * De quién son los ajustes de `localStorage` ahora mismo.
 *
 * Se guarda aparte del snapshot porque no forma parte de lo que la
 * interfaz pinta: es la pregunta "¿esto es mío?", y la respuesta cambia
 * con la sesión sin que cambie ni un color.
 */
let owner: string | null = null;

/** Un cambio hecho en esta pestaña. */
function commit(settings: Settings): void {
  apply(settings, owner);

  /* Sin sesión el destino es localStorage y no hay nada más que hacer;
     con sesión, el cambio tiene que llegar al backend o no está guardado
     en ninguna parte. Se pregunta por `signedIn` y no por `saved` porque
     una cuenta recién creada no tiene nada guardado todavía y aun así
     su primer ajuste tiene que viajar. */
  if (signedIn) schedule();
}

/** Un valor que el backend acaba de confirmar. */
function remote(
  theme: unknown,
  avatar: { shape?: unknown; eyes?: unknown; color?: unknown } | null,
): { theme: ThemeId; avatar: { shape: EyeShape; eyes: EyeLook; color: ThemeId } } | null {
  return isThemeId(theme) && isEyeShape(avatar?.shape) && isEyeLook(avatar?.eyes)
    ? {
        theme,
        avatar: {
          shape: avatar.shape,
          eyes: avatar.eyes,
          color: isThemeId(avatar.color) ? avatar.color : "mono",
        },
      }
    : null;
}

/**
 * La fila del backend traducida a los cuatro valores del store.
 *
 * Un `null` —una cuenta que nunca eligió— cae a los valores por defecto y
 * no a lo que hubiera en el navegador, y no es un detalle menor: eso
 * puede ser de *otra* cuenta, y el color de una saliendo en la ficha de
 * la otra es un fallo de identidad, no una preferencia. Los ajustes que
 * no son de esta persona se borran antes de llegar aquí; ver `stolen`
 * más abajo.
 */
function adopt(theme: unknown, avatar: { shape?: unknown; eyes?: unknown; color?: unknown } | null): void {
  const settings: Settings = {
    ...getSnapshot(),
    theme: isThemeId(theme) ? theme : defaults.theme,
    eyeShape: isEyeShape(avatar?.shape) ? avatar.shape : defaults.eyeShape,
    eyeLook: isEyeLook(avatar?.eyes) ? avatar.eyes : defaults.eyeLook,
    avatarColor: isThemeId(avatar?.color) ? avatar.color : defaults.avatarColor,
  };

  const now = getSnapshot();

  /* Idempotente a propósito: esto entra en cada navegación, porque la
     respuesta de la sesión se pide en cada cambio de ruta. Si escribiera
     sin comparar, refrescar la página reventaría el snapshot en cada
     clic del dock: un render entero por nada. */
  if (
    now.theme === settings.theme &&
    now.eyeShape === settings.eyeShape &&
    now.eyeLook === settings.eyeLook &&
    now.avatarColor === settings.avatarColor
  ) {
    return;
  }

  apply(settings, owner);
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const settings = useSyncExternalStore(subscribe, getSnapshot, () => serverSettings);
  const { user, isSignedIn, status } = useAuth();

  /* La respuesta de la sesión trae los ajustes dentro del usuario, así
     que no hace falta pedir nada aparte: es el mismo viaje que ya hace
     el dock para saber si hay sesión. Solo se mira cuando la respuesta
     ha llegado —mientras `status` es "loading" lo único que hay es una
     pista optimista, y dejar que esa pista decidiera los ajustes sería
     dejar que un estado provisional se Guardara en la fila de la
     cuenta. */
  useEffect(() => {
    if (status === "loading") return;

    /* ── CERRAR SESIÓN ─────────────────────────────────────
       Lo que hay en `localStorage` era de alguien, y ese alguien ya no
       está. Se borra entero, no se deja "por si acaso": dejarlo sería
       que el siguiente que abra el navegador en este equipo empiece
       viendo el tema y el avatar de un desconocido. */
    if (!isSignedIn || !user) {
      saved = null;
      signedIn = false;
      dirty = false;
      owner = null;

      try {
        window.localStorage.removeItem(SETTINGS_KEY);
      } catch {
        // Sin almacenamiento: no hay nada que borrar.
      }

      /* A los valores por defecto. No solo al snapshot: también al
         `data-theme` del documento, que el script de la carga ya pintó
         con lo que había en localStorage. Si no, la página se queda en
         el color del otro con el store diciendo que es cyan. */
      const reset: Settings = { ...defaults, reduceMotion: prefersReducedMotion() };
      snapshot = null;
      apply(reset, null);

      setSync("local");
      return;
    }

    /* ── CAMBIAR DE CUENTA ──────────────────────────────────
       La respuesta trae los ajustes de esta persona, así que lo que hay
       en el navegador deja de importar: manda la fila. Y antes de nada
       se comprueba de quién era lo guardado, porque si era de otro se
       descarta —y con ello el `data-theme` que el script ya pintó— en
       lugar de quedarse con los ajustes de la cuenta anterior. */
    const stored = readStored();
    const stolen = stored !== null && stored.owner !== user.id;

    owner = user.id;
    saved = remote(user.theme, user.avatar);
    signedIn = true;
    setSync("synced");

    if (stolen) {
      /* Lo que hay en el navegador no es de esta persona, así que ni
         se mira: se empieza por lo que el backend dice de ella. Un
         `null` del backend —una cuenta que nunca eligió nada— cae a los
         valores por defecto, no a lo que hubiera en la otra máquina. */
      snapshot = null;
      apply({ ...defaults, reduceMotion: prefersReducedMotion() }, owner);
    }

    /* Con un cambio propio sin confirmar, la fila que acaba de llegar es
       más vieja que lo que hay en pantalla. Se anota como referencia
       para el diff —para no reenviar lo que ya se mandó bien— pero no
       se pinta: pisar la elección de alguien porque un GET llegó un
       segundo tarde sería un fallo, no una corrección. */
    if (!dirty) adopt(user.theme, user.avatar);
  }, [status, isSignedIn, user]);

  /* Sin `useMemo`, y el motivo es `sync`: es una variable del módulo, no
     un estado, así que no vale como dependencia —memoizar contra ella no
     la puede volver a leer cuando cambia y el `STORAGE` del panel se
     quedaría en `LOCAL` para siempre—. El objeto es pequeño y este
     componente solo se vuelve a pintar cuando el store anuncia algo, que
     es justo cuando el valor tiene que cambiar. */
  const value: SettingsContextValue = {
    ...settings,
    setTheme: (theme: ThemeId) => commit({ ...getSnapshot(), theme }),
    setReduceMotion: (reduceMotion: boolean) => commit({ ...getSnapshot(), reduceMotion }),
    setEyeShape: (eyeShape: EyeShape) => commit({ ...getSnapshot(), eyeShape }),
    setEyeLook: (eyeLook: EyeLook) => commit({ ...getSnapshot(), eyeLook }),
    setAvatarDraft: (eyeShape: EyeShape, eyeLook: EyeLook, avatarColor: ThemeId) =>
      apply({ ...getSnapshot(), eyeShape, eyeLook, avatarColor }, owner),
    saveAvatarDraft: () => {
      if (signedIn) schedule();
    },
    restoreAvatarDraft: (eyeShape: EyeShape, eyeLook: EyeLook, avatarColor: ThemeId) =>
      apply({ ...getSnapshot(), eyeShape, eyeLook, avatarColor }, owner),
    reset: () => commit({ ...defaults, reduceMotion: prefersReducedMotion() }),
    sync,
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);

  if (!context) {
    throw new Error("useSettings debe usarse dentro de <SettingsProvider>");
  }

  return context;
}
