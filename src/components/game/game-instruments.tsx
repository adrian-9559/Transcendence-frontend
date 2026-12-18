"use client";

import { ArrowDown, MoveHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";

/* ══ indicadores del HUD ══════════════════════════════════════
   Cuatro cajas arriba, con el mismo marco que los botones de pausa
   y pantalla completa (borde `vector-line`, fondo negro al 70 %):

   - DESCENT: velocidad de bajada, con barra y una marca en el límite.
   - SIDEWAYS: velocidad lateral, igual (Unity la manda sin signo).
   - ALTITUDE: altura sobre el suelo.
   - FUEL: combustible en 10 bloques y en %.

   Solo se ponen en rojo el número y la barra de lo que pasa del
   límite (bajada, lateral) o el combustible con un 25 % o menos;
   nunca el marco entero.

   Alineación: todo va en una rejilla a 8 px del borde y con 8 px
   entre cajas, la misma medida que separa los botones de pausa y
   pantalla completa (`right-2 top-2 gap-2` en `unity-game.tsx`). Las
   dos últimas columnas de 44 px son el hueco de esos botones, así
   que los bordes coinciden:

   - Caja estrecha (móvil): DESCENT · SIDEWAYS · [pausa] · [pantalla]
     y debajo ALTITUDE · FUEL (FUEL llega hasta el borde derecho).
   - Caja ancha (ordenador): una fila; velocidades a la izquierda,
     altura y combustible a la derecha, pegados a los botones.

   Se decide por el ancho de la caja del juego (container query), no
   de la ventana: así vale también en pantalla completa.

   Los datos llegan de Unity por el puente (`moonlander:telemetry`,
   ~12 Hz, ver HUDController.cs); la web solo los dibuja. Van por
   debajo del menú de pausa y del modal de resultado (ambos `z-10`). */

type Telemetry = {
  /** Combustible que queda en el tanque. */
  fuel: number;
  fuelMax: number;
  /** Descenso en unidades/s (0 subiendo). */
  vSpeed: number;
  /** Velocidad lateral en unidades/s, sin signo. */
  hSpeed: number;
  altitude: number;
  /** Límites de aterrizaje: pasar de ellos es estrellarse. */
  vLimit: number;
  hLimit: number;
};

const IDLE: Telemetry = {
  fuel: 100,
  fuelMax: 100,
  vSpeed: 0,
  hSpeed: 0,
  altitude: 0,
  vLimit: 2.5,
  hLimit: 1.5,
};

/** Bloques de la barra de combustible. */
const FUEL_BLOCKS = 10;
/** Por debajo de esto el combustible se pone en rojo. */
const FUEL_LOW = 0.25;

const CELL =
  "flex h-11 min-w-0 flex-col justify-between border border-vector-line bg-void/70 px-2 py-1.5";
const LABEL =
  "flex items-center justify-between gap-2 text-[0.5rem] leading-none tracking-[0.14em] text-vector-dim";
const VALUE = "flex items-center gap-1 text-[0.8rem] leading-none";

export function GameInstruments() {
  const { t: translate } = useLanguage();
  const [t, setT] = useState<Telemetry>(IDLE);

  useEffect(() => {
    const onTelemetry = (event: Event) => {
      try {
        const parsed = JSON.parse(
          (event as CustomEvent<string>).detail,
        ) as Partial<Telemetry>;

        setT((prev) => ({
          fuel: num(parsed.fuel, prev.fuel),
          fuelMax: num(parsed.fuelMax, prev.fuelMax),
          vSpeed: num(parsed.vSpeed, prev.vSpeed),
          hSpeed: num(parsed.hSpeed, prev.hSpeed),
          altitude: num(parsed.altitude, prev.altitude),
          vLimit: num(parsed.vLimit, prev.vLimit),
          hLimit: num(parsed.hLimit, prev.hLimit),
        }));
      } catch {
        // JSON ilegible: se queda la última lectura buena.
      }
    };

    window.addEventListener("moonlander:telemetry", onTelemetry);
    return () => window.removeEventListener("moonlander:telemetry", onTelemetry);
  }, []);

  const fuelRatio = ratio(t.fuel, t.fuelMax);
  const fuelLow = fuelRatio <= FUEL_LOW;
  const litBlocks = Math.ceil(fuelRatio * FUEL_BLOCKS);

  return (
    <div
      role="group"
      aria-label={translate("instruments.aria")}
      className="@container pointer-events-none absolute inset-x-0 top-0"
      style={{ fontFamily: "var(--font-pixel)" }}
    >
      <div className="m-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem_2.75rem] gap-2 @min-[44rem]:grid-cols-[minmax(0,11rem)_minmax(0,11rem)_1fr_minmax(0,8rem)_minmax(0,11rem)_2.75rem_2.75rem]">
        <SpeedCell
          className="col-start-1 row-start-1"
          label={translate("instruments.descent")}
          icon={<ArrowDown size={12} strokeWidth={2.5} aria-hidden />}
          value={t.vSpeed}
          limit={t.vLimit}
        />
        <SpeedCell
          className="col-start-2 row-start-1"
          label={translate("instruments.sideways")}
          icon={<MoveHorizontal size={13} strokeWidth={2.5} aria-hidden />}
          value={t.hSpeed}
          limit={t.hLimit}
        />

        <div
          className={`${CELL} col-start-1 row-start-2 @min-[44rem]:col-start-4 @min-[44rem]:row-start-1`}
        >
          <span className={LABEL}>{translate("instruments.altitude")}</span>
          <span className={`${VALUE} text-vector`}>
            {Math.round(t.altitude)}
            <span className="text-[0.5rem] text-vector-dim">M</span>
          </span>
        </div>

        <div
          className={`${CELL} col-span-3 col-start-2 row-start-2 @min-[44rem]:col-span-1 @min-[44rem]:col-start-5 @min-[44rem]:row-start-1`}
          aria-label={`${translate("instruments.fuel")} ${Math.round(fuelRatio * 100)}%`}
        >
          <span className={LABEL}>
            {translate("instruments.fuel")}
            <span className={fuelLow ? "text-alert" : "text-vector"}>
              {Math.round(fuelRatio * 100)}%
            </span>
          </span>
          <span className="flex gap-[3px]" aria-hidden>
            {Array.from({ length: FUEL_BLOCKS }, (_, i) => (
              <span
                key={i}
                className={`h-[5px] flex-1 ${
                  i < litBlocks
                    ? fuelLow
                      ? "bg-alert"
                      : "bg-vector"
                    : "bg-vector-line"
                }`}
              />
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Velocidad con barra: la barra llega al doble del límite, así que la
 * marca del límite queda siempre en el centro. Pasado el límite, el
 * número y la barra se ponen en rojo.
 */
function SpeedCell({
  className,
  label,
  icon,
  value,
  limit,
}: {
  className: string;
  label: string;
  icon: React.ReactNode;
  value: number;
  limit: number;
}) {
  const { t: translate } = useLanguage();
  const over = value > limit;
  const fill = ratio(value, limit * 2);
  const tone = over ? "text-alert" : "text-vector";

  return (
    <div className={`${CELL} ${className}`}>
      <span className={LABEL}>
        {label}
        <span className="hidden text-vector-mid @min-[44rem]:inline">
          {translate("instruments.max")} {limit.toFixed(1)}
        </span>
      </span>
      <span className={`${VALUE} ${tone}`}>
        {icon}
        {value.toFixed(1)}
      </span>
      <span className="relative h-[3px] bg-vector-line" aria-hidden>
        <span
          className={`hud-fill absolute inset-y-0 left-0 ${over ? "bg-alert" : "bg-vector"}`}
          style={{ width: `${fill * 100}%` }}
        />
        <span className="absolute -top-[2px] left-1/2 h-[7px] w-px bg-vector-dim" />
      </span>
    </div>
  );
}

/** Rango de una lectura sobre su tope, recortado a 0..1. */
function ratio(value: number, max: number): number {
  if (!(max > 0)) return 0;
  const t = value / max;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : fallback;
}
