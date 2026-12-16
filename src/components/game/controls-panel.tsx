"use client";

import { useEffect, useState } from "react";
import {
  isSupportedKey,
  keyLabel,
  useIsTouchDevice,
  type BindingAction,
  type GameControls,
} from "@/lib/game-controls";

/* Panel de controles: táctiles (botones o joystick, solo en aparatos
   táctiles) y teclas. Sale en dos sitios con el mismo estado guardado: el menú de
   pausa del juego (CONTROLS) y la página de ajustes. Quien lo pinta
   le pasa el estado de `useGameControls()`; el juego, además, manda
   cada cambio a Unity. */

const BINDING_ROWS: { action: BindingAction; label: string; hint: string }[] = [
  { action: "left", label: "ROTATE LEFT", hint: "YAW COUNTER-CLOCKWISE" },
  { action: "right", label: "ROTATE RIGHT", hint: "YAW CLOCKWISE" },
  { action: "thrust", label: "THRUST", hint: "FIRE MAIN ENGINE" },
];

const TOUCH_LAYOUTS = [
  ["buttons", "BUTTONS"],
  ["stick", "STICK+▲"],
] as const;

const CHIP =
  "hud-chip min-w-[3.5rem] cursor-pointer border px-2.5 py-1.5 text-center transition-colors";
const CHIP_ON = "border-neon bg-neon/10 text-neon";
const CHIP_OFF =
  "border-vector-line bg-void text-vector hover:border-neon hover:text-neon";

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <div className="min-w-0 sm:shrink-0">
        <p className="hud text-[0.7rem] text-vector">{label}</p>
        <p className="hud mt-1 text-[0.65rem] tracking-widest text-vector-mid">
          {hint}
        </p>
      </div>
      <span className="flex flex-wrap gap-2 sm:justify-end">{children}</span>
    </div>
  );
}

export function ControlsPanel({
  controls,
  onBack,
}: {
  controls: GameControls;
  /** En el menú de pausa: vuelve a PAUSED. En ajustes no hay. */
  onBack?: () => void;
}) {
  const {
    bindings,
    setKey,
    resetBindings,
    touchLayout,
    setTouchLayout,
  } = controls;

  const isTouchDevice = useIsTouchDevice();

  const [capturing, setCapturing] = useState<{
    action: BindingAction;
    index: number;
  } | null>(null);

  /* Captura de tecla: la siguiente que se pulse va a la ranura
     elegida; ESC cancela. Solo valen las que entiende el juego
     (flechas, espacio, W A S D): con otra sigue esperando. Escucha en
     fase de captura y corta el evento, para que el juego no lo vea
     (ESC cerraría la pausa, F pondría la pantalla completa). */
  useEffect(() => {
    if (!capturing) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === "Escape") {
        setCapturing(null);
        return;
      }
      if (!isSupportedKey(event.code)) return;
      setKey(capturing.action, capturing.index, event.code);
      setCapturing(null);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, [capturing, setKey]);

  return (
    <div className="space-y-4">
      {/* Solo con pantalla táctil: los botones en pantalla salen
          siempre ahí (sin ellos no se podría jugar) y nunca en un
          ordenador, así que lo único que se elige es cómo son. */}
      {isTouchDevice && (
        <div className="divide-y divide-vector-line border-y border-vector-line">
          <Row label="TOUCH LAYOUT" hint="BUTTONS OR STICK">
            {TOUCH_LAYOUTS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTouchLayout(value)}
                aria-label={`Touch layout ${label}`}
                aria-pressed={touchLayout === value}
                className={`${CHIP} ${touchLayout === value ? CHIP_ON : CHIP_OFF}`}
              >
                {label}
              </button>
            ))}
          </Row>
        </div>
      )}

      <div className="text-center">
        <p className="hud text-vector">KEY BINDINGS</p>
        <p className="hud mt-1 text-[0.65rem] tracking-widest text-vector-mid">
          REMAP YOUR CONTROLS
        </p>
      </div>

      <div className="divide-y divide-vector-line border-y border-vector-line">
        {BINDING_ROWS.map(({ action, label, hint }) => (
          <Row key={action} label={label} hint={hint}>
            {bindings[action].map((code, index) => {
              const isCapturing =
                capturing?.action === action && capturing.index === index;
              return (
                <button
                  key={`${action}-${index}`}
                  type="button"
                  onClick={() => setCapturing({ action, index })}
                  aria-label={`Rebind ${label} slot ${index + 1}, currently ${keyLabel(code)}`}
                  className={`${CHIP} ${
                    isCapturing ? `blink ${CHIP_ON}` : CHIP_OFF
                  }`}
                >
                  {isCapturing ? "PRESS…" : keyLabel(code) || "—"}
                </button>
              );
            })}
          </Row>
        ))}
      </div>

      <p className="hud text-center text-[0.65rem] leading-relaxed tracking-widest text-vector-mid">
        {/* Tres líneas cortas: en el móvil no se parten a mitad. */}
        CLICK A SLOT, PRESS A KEY
        <br />
        ARROWS · SPACE · W A S D
        <br />
        ESC CANCELS
      </p>

      {/* En el móvil, uno encima del otro: al lado no cabe RESET KEYS. */}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => {
            setCapturing(null);
            resetBindings();
          }}
          className="hud flex-1 cursor-pointer border border-vector-line py-2 text-vector-dim transition-colors hover:border-neon hover:text-neon"
        >
          RESET KEYS
        </button>
        {onBack && (
          <button
            type="button"
            onClick={() => {
              setCapturing(null);
              onBack();
            }}
            className="hud flex-1 cursor-pointer border-2 border-neon bg-neon py-2 font-semibold text-void transition-colors hover:bg-void hover:text-neon"
          >
            BACK
          </button>
        )}
      </div>
    </div>
  );
}
