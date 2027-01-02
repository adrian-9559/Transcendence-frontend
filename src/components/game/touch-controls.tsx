"use client";
import { useLanguage } from "@/components/i18n/language-provider";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TouchLayout } from "@/lib/game-controls";

/* ══ controles táctiles del módulo ════════════════════════════
   Para jugar en móvil, donde no hay teclado físico. Dos
   distribuciones a elegir en CONTROLS (pausa o /settings):

   - `buttons`: girar ↺ ↻ a la izquierda y THRUST grande a la
     derecha. Los de giro llevan flechas curvas, no ◀ ▶: giran la
     nave, no la mueven de lado.
   - `stick`: joystick virtual a la izquierda (eje X = giro) y
     botón THRUST a la derecha.

   Hablan con Unity por el mismo canal que el resto (`SendMessage`
   a la `APIManager`: `SetTouch("left:1")`, … — ver APIManager.cs).
   Con `pointer` events y `touch-action: none`: funciona con dedo,
   ratón y lápiz, y varios dedos a la vez (girar y empujar con dos
   manos) porque cada control lleva sus propios eventos.

   Cuando `suspended` se activa (menú abierto o partida terminada)
   se suelta todo sin mandar nada: así no queda un empuje pegado si
   se pausa con el dedo puesto. */

type TouchAction = "left" | "right" | "thrust";

type TouchControlsProps = {
  layout: TouchLayout;
  suspended: boolean;
  send: (command: `${TouchAction}:${"0" | "1"}`) => void;
};

const BTN =
  "pointer-events-auto flex cursor-pointer touch-none items-center justify-center rounded-full border-2 border-neon bg-void/70 text-neon select-none active:bg-neon active:text-void";
/* Giro 72 px (88 en pantallas anchas) y empuje 88 (104): de sobra
   para el pulgar (Apple pide 44) sin tapar tanto el suelo. */
const BTN_SMALL = "h-18 w-18 sm:h-22 sm:w-22";
const BTN_BIG = "h-22 w-22 sm:h-26 sm:w-26";

export function TouchControls({ layout, suspended, send }: TouchControlsProps) {
  const { t } = useLanguage();
  /* Lo que Unity cree que está pulsado. Mandar solo cambios evita
     spamear `SendMessage` a cada frame del joystick. */
  const pressedRef = useRef<Record<TouchAction, boolean>>({
    left: false,
    right: false,
    thrust: false,
  });
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const setPressed = useCallback((action: TouchAction, pressed: boolean) => {
    if (pressedRef.current[action] === pressed) return;
    pressedRef.current[action] = pressed;
    sendRef.current(`${action}:${pressed ? "1" : "0"}`);
  }, []);

  const releaseAll = useCallback(() => {
    (Object.keys(pressedRef.current) as TouchAction[]).forEach((action) =>
      setPressed(action, false),
    );
  }, [setPressed]);

  /* Al suspender (menú/modal) o desmontar: soltar todo. */
  useEffect(() => {
    if (suspended) releaseAll();
  }, [suspended, releaseAll]);

  useEffect(() => releaseAll, [releaseAll]);

  if (suspended) return null;

  return (
    <div
      aria-label={t("game.touchControlsAria")}
      className="game-touch pointer-events-none absolute inset-x-0 bottom-20 z-[5] flex items-end justify-between px-4 pb-2 sm:bottom-24 sm:px-6"
    >
      {layout === "stick" ? (
        <Stick setPressed={setPressed} />
      ) : (
        <div className="flex gap-3">
          <HoldButton
            label={<TurnArrow />}
            aria={t("game.turnLeftAria")}
            onChange={(pressed) => setPressed("left", pressed)}
          />
          <HoldButton
            label={<TurnArrow mirrored />}
            aria={t("game.turnRightAria")}
            onChange={(pressed) => setPressed("right", pressed)}
          />
        </div>
      )}
      <HoldButton
        label={<ThrustArrow />}
        aria={t("game.thrustAria")}
        big
        onChange={(pressed) => setPressed("thrust", pressed)}
      />
    </div>
  );
}

/**
 * Flecha curva de giro (↺). Dibujada en SVG porque la fuente pixel no
 * trae ↺ ↻. `mirrored` la voltea para el giro a la derecha (↻). Usa
 * `currentColor`: al pulsar se invierte con el botón. La caja del
 * dibujo (flecha y punta) está centrada en el viewBox, así la flecha
 * queda en el centro del círculo y la volteada también.
 */
function TurnArrow({ mirrored }: { mirrored?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`h-10 w-10 sm:h-12 sm:w-12 ${mirrored ? "-scale-x-100" : ""}`}
    >
      <path
        d="M21.5 12.7 A8.5 8.5 0 0 0 5.5 12.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <polygon points="4,16.9 2.5,11.6 8.5,13.8" fill="currentColor" />
    </svg>
  );
}

/**
 * Triángulo de empuje (▲) en SVG en vez del carácter: el carácter se
 * colocaba según la fuente y no quedaba en el centro del círculo.
 * Bajado un poco respecto a su caja para que se vea centrado (el peso
 * de un triángulo está en la base).
 */
function ThrustArrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-9 w-9 sm:h-10 sm:w-10">
      <polygon points="12,6.5 19.5,18.5 4.5,18.5" fill="currentColor" />
    </svg>
  );
}

/** Botón que manda pulsado/soltado (dedo, ratón o lápiz). */
function HoldButton({
  label,
  aria,
  big,
  onChange,
}: {
  label: React.ReactNode;
  aria: string;
  big?: boolean;
  onChange: (pressed: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-label={aria}
      className={`${BTN} ${big ? BTN_BIG : BTN_SMALL}`}
      onPointerDown={(event) => {
        event.preventDefault();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Puntero sintético o ya liberado: el botón sigue mandando.
        }
        onChange(true);
      }}
      onPointerUp={() => onChange(false)}
      onPointerCancel={() => onChange(false)}
      onLostPointerCapture={() => onChange(false)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {label}
    </button>
  );
}

/**
 * Joystick virtual de un eje: el desplazamiento horizontal manda
 * giro, con zona muerta central. Solo informa cambios de lado para
 * no spamear a Unity.
 */
function Stick({
  setPressed,
}: {
  setPressed: (action: TouchAction, pressed: boolean) => void;
}) {
  const { t } = useLanguage();
  const RADIUS = 44;
  const DEAD = 0.35;
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activeRef = useRef<number | null>(null);
  const centerRef = useRef({ x: 0, y: 0 });

  const steer = useCallback(
    (dx: number) => {
      const t = dx / RADIUS;
      if (t < -DEAD) {
        setPressed("left", true);
        setPressed("right", false);
      } else if (t > DEAD) {
        setPressed("left", false);
        setPressed("right", true);
      } else {
        setPressed("left", false);
        setPressed("right", false);
      }
    },
    [setPressed],
  );

  return (
    <div
      role="slider"
      aria-label={t("game.joystickAria")}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Math.round((knob.x / RADIUS) * 10) / 10}
      className="pointer-events-auto relative h-28 w-28 touch-none rounded-full border-2 border-neon bg-void/70 select-none sm:h-32 sm:w-32"
      onPointerDown={(event) => {
        event.preventDefault();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Puntero sintético o ya liberado: el joystick sigue mandando.
        }
        activeRef.current = event.pointerId;
        const rect = event.currentTarget.getBoundingClientRect();
        centerRef.current = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      }}
      onPointerMove={(event) => {
        if (activeRef.current !== event.pointerId) return;
        const dx = event.clientX - centerRef.current.x;
        const clamped = Math.max(-RADIUS, Math.min(RADIUS, dx));
        setKnob({ x: clamped, y: 0 });
        steer(dx);
      }}
      onPointerUp={(event) => {
        if (activeRef.current !== event.pointerId) return;
        activeRef.current = null;
        setKnob({ x: 0, y: 0 });
        steer(0);
      }}
      onPointerCancel={() => {
        activeRef.current = null;
        setKnob({ x: 0, y: 0 });
        steer(0);
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span
        aria-hidden
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        className="absolute left-1/2 top-1/2 -ml-6 -mt-6 h-12 w-12 rounded-full border border-neon bg-neon/40 sm:-ml-7 sm:-mt-7 sm:h-14 sm:w-14"
      />
    </div>
  );
}
