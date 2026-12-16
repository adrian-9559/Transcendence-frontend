"use client";

import { useEffect, useState } from "react";

/* ══ instrumentos analógicos del HUD ═══════════════════════════
   Los relojes del módulo: agujas y un artificial horizon en vez de
   los textos FUEL / H-SPEED / V-SPEED / ALTITUDE que pintaba Unity.

   Montados como un panel de chapa de velocimetro antiguo: tornillos
   avellanados, esferas con pátina y reflejo de cristal, y una placa
   grabada bajo cada reloj con lo que mide. Los acentos —aguja,
   marcas, dígitos— siguen siendo los del tema (`--color-neon`), así
   que el panel es viejo pero no ajeno a la web.

   Los datos llegan de Unity por el puente (`moonlander:telemetry`,
   ~12 Hz, ver HUDController.cs); la web solo los dibuja. Van por
   debajo del menú de pausa y del modal de resultado (ambos `z-10`),
   así que al abrirlos el panel queda tapado y no compite. */

type Telemetry = {
  /** Combustible que queda en el tanque. */
  fuel: number;
  fuelMax: number;
  /** Descenso en unidades/s (0 subiendo). */
  vSpeed: number;
  /** Velocidad lateral en unidades/s. */
  hSpeed: number;
  altitude: number;
  /** Inclinación firmada respecto a la vertical, en grados. */
  angle: number;
  /** Límites de aterrizaje, para las zonas rojas. */
  vLimit: number;
  hLimit: number;
};

const IDLE: Telemetry = {
  fuel: 100,
  fuelMax: 100,
  vSpeed: 0,
  hSpeed: 0,
  altitude: 0,
  angle: 0,
  vLimit: 1.5,
  hLimit: 1.1,
};

/** Recorrido de la aguja: 270°, empezando abajo a la izquierda. */
const SWEEP = 270;
const START = -135;

/** Valor 0..1 → grados de la aguja (0 = arriba, giro a la derecha). */
function needleAngle(t: number): number {
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
  return START + clamped * SWEEP;
}

/** Punto del círculo (r, ángulo desde arriba en el sentido de las agujas). */
function polar(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [50 + r * Math.sin(a), 50 - r * Math.cos(a)];
}

/** Arco entre dos ángulos de la aguja, en el sistema del SVG. */
function arc(r: number, from: number, to: number): string {
  const [x1, y1] = polar(r, from);
  const [x2, y2] = polar(r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

const LABEL_STYLE: React.CSSProperties = {
  fontFamily: "var(--font-pixel)",
};

/**
 * Degradados compartidos por todas las esferas: chapa del aro, cara
 * envejecida y clip. Van en un `<defs>` aparte y los relojes los
 * referencian por id, que en SVG sirve de punta a punta del
 * documento — así no se repite el mismo degradado cinco veces.
 */
function PanelDefs() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <defs>
        <clipPath id="gp-clip">
          <circle cx="50" cy="50" r="45" />
        </clipPath>

        <radialGradient id="gp-face" cx="40%" cy="34%" r="76%">
          <stop offset="0%" stopColor="#31313a" />
          <stop offset="52%" stopColor="#21212a" />
          <stop offset="100%" stopColor="#121218" />
        </radialGradient>

        <linearGradient id="gp-rim" x1="0.1" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#8d8d97" />
          <stop offset="38%" stopColor="#4a4a53" />
          <stop offset="72%" stopColor="#2c2c34" />
          <stop offset="100%" stopColor="#5c5c66" />
        </linearGradient>

        <linearGradient id="gp-window" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#08080a" />
          <stop offset="100%" stopColor="#131318" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Pátina y reflejo de cristal, comunes a todas las esferas. */
function AgedGlass() {
  return (
    <g clipPath="url(#gp-clip)">
      {/* reflejo del cristal, arriba a la izquierda */}
      <ellipse
        cx="33"
        cy="23"
        rx="27"
        ry="14"
        transform="rotate(-28 33 23)"
        fill="#ffffff"
        fillOpacity="0.055"
      />
      {/* rayones de uso */}
      <path
        d="M16 36 L46 21"
        stroke="#ffffff"
        strokeOpacity="0.05"
        strokeWidth="0.7"
        strokeLinecap="round"
      />
      <path
        d="M58 76 L86 61"
        stroke="#ffffff"
        strokeOpacity="0.04"
        strokeWidth="0.6"
        strokeLinecap="round"
      />
      <path
        d="M31 80 L54 90"
        stroke="#ffffff"
        strokeOpacity="0.035"
        strokeWidth="0.6"
        strokeLinecap="round"
      />
      {/* manchas de pátina */}
      <circle cx="74" cy="31" r="10" fill="#8a6a3a" fillOpacity="0.05" />
      <circle cx="23" cy="66" r="8" fill="#8a6a3a" fillOpacity="0.045" />
      <circle cx="60" cy="16" r="6" fill="#3f5a4a" fillOpacity="0.05" />
    </g>
  );
}

/** Aro metálico + junta interior, dibujado encima de todo. */
function MetalBezel() {
  return (
    <>
      <circle
        cx="50"
        cy="50"
        r="47.5"
        fill="none"
        stroke="url(#gp-rim)"
        strokeWidth="4"
      />
      <circle
        cx="50"
        cy="50"
        r="45"
        fill="none"
        stroke="#000000"
        strokeOpacity="0.5"
        strokeWidth="1.2"
      />
    </>
  );
}

type DialProps = {
  /** Posición de la aguja en 0..1. */
  value: number;
  /** Lectura escrita en la ventanilla. */
  readout: string;
  /** Arco recorrido antes del límite, en 0..1. */
  safeArc?: [number, number];
  /** Arco de peligro, en 0..1. */
  dangerArc?: [number, number];
  /** La aguja pasa a alerta (se salió de los límites). */
  over?: boolean;
  aria: string;
};

function Dial({ value, readout, safeArc, dangerArc, over, aria }: DialProps) {
  const ticks = Array.from({ length: 11 }, (_, i) => i);

  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={aria}
      className="h-14 w-14 shrink-0 sm:h-20 sm:w-20 lg:h-24 lg:w-24"
    >
      {/* esfera envejecida */}
      <circle cx="50" cy="50" r="45" fill="url(#gp-face)" />
      <AgedGlass />

      {/* zonas de la escala */}
      {safeArc && (
        <path
          d={arc(41, needleAngle(safeArc[0]), needleAngle(safeArc[1]))}
          fill="none"
          stroke="var(--color-neon)"
          strokeOpacity="0.5"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}
      {dangerArc && (
        <path
          d={arc(41, needleAngle(dangerArc[0]), needleAngle(dangerArc[1]))}
          fill="none"
          stroke="var(--color-alert)"
          strokeOpacity="0.78"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}

      {/* marcas */}
      {ticks.map((i) => {
        const a = needleAngle(i / 10);
        const major = i % 5 === 0;
        const [x1, y1] = polar(major ? 30 : 34, a);
        const [x2, y2] = polar(37, a);
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--color-vector-dim)"
            strokeWidth={major ? 1.7 : 0.9}
            strokeLinecap="round"
          />
        );
      })}

      {/* aguja */}
      <g
        className="gauge-needle"
        transform={`rotate(${needleAngle(value)} 50 50)`}
      >
        <line
          x1="50"
          y1="56"
          x2="50"
          y2="15"
          stroke={over ? "var(--color-alert)" : "var(--color-neon)"}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="50" cy="59" r="1.6" fill="var(--color-vector-dim)" />
      </g>

      {/* contrapeso del eje */}
      <circle
        cx="50"
        cy="50"
        r="3.6"
        fill="#16161b"
        stroke="url(#gp-rim)"
        strokeWidth="1.6"
      />

      {/* ventanilla del valor, en el hueco de la escala */}
      <rect
        x="34"
        y="63"
        width="32"
        height="15"
        rx="2"
        fill="url(#gp-window)"
        stroke="#3d3d45"
        strokeWidth="1"
      />
      <text
        x="50"
        y="74.2"
        textAnchor="middle"
        style={LABEL_STYLE}
        fontSize="9.5"
        fill={over ? "var(--color-alert)" : "var(--color-neon)"}
      >
        {readout}
      </text>

      <MetalBezel />
    </svg>
  );
}

/**
 * Artificial horizon: la pantalla analógica de actitud. El horizonte
 * gira en contra de la inclinación de la nave (visto desde dentro),
 * con el símbolo de la nave fijo encima.
 */
function Horizon({ angle, aria }: { angle: number; aria: string }) {
  /* Se acota a ±60°: fuera de ahí la escala ya no se lee, y el valor
     real lo da el resto de instrumentos. */
  const clamped = angle < -60 ? -60 : angle > 60 ? 60 : angle;

  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={aria}
      className="h-14 w-14 shrink-0 sm:h-20 sm:w-20 lg:h-24 lg:w-24"
    >
      <circle cx="50" cy="50" r="45" fill="url(#gp-face)" />

      <g clipPath="url(#gp-clip)">
        <g
          className="gauge-needle"
          transform={`rotate(${-clamped} 50 50)`}
        >
          {/* cielo */}
          <rect x="-70" y="-70" width="240" height="120" fill="#0a1522" />
          {/* regolito */}
          <rect x="-70" y="50" width="240" height="160" fill="#2b241d" />
          {/* horizonte */}
          <line
            x1="-70"
            y1="50"
            x2="170"
            y2="50"
            stroke="var(--color-neon)"
            strokeWidth="1.6"
          />
          {/* escala de morro */}
          <line
            x1="34"
            y1="50"
            x2="44"
            y2="50"
            stroke="var(--color-neon)"
            strokeOpacity="0.55"
            strokeWidth="1"
          />
          <line
            x1="56"
            y1="50"
            x2="66"
            y2="50"
            stroke="var(--color-neon)"
            strokeOpacity="0.55"
            strokeWidth="1"
          />
        </g>

        {/* pátina por encima del paisaje, como el resto de esferas */}
        <ellipse
          cx="33"
          cy="23"
          rx="27"
          ry="14"
          transform="rotate(-28 33 23)"
          fill="#ffffff"
          fillOpacity="0.05"
        />
        <circle cx="74" cy="31" r="10" fill="#8a6a3a" fillOpacity="0.05" />
        <circle cx="23" cy="66" r="8" fill="#8a6a3a" fillOpacity="0.045" />
      </g>

      {/* símbolo de la nave, fijo */}
      <line
        x1="24"
        y1="50"
        x2="42"
        y2="50"
        stroke="var(--color-vector)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="58"
        y1="50"
        x2="76"
        y2="50"
        stroke="var(--color-vector)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle
        cx="50"
        cy="50"
        r="2.6"
        fill="none"
        stroke="var(--color-vector)"
        strokeWidth="1.6"
      />

      <MetalBezel />
    </svg>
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

export function GameInstruments() {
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
          angle: num(parsed.angle, prev.angle),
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
  const vRatio = ratio(t.vSpeed, 5);
  const hRatio = ratio(t.hSpeed, 3);
  const altRatio = ratio(t.altitude, 30);
  const dangerV = ratio(t.vLimit, 5);
  const dangerH = ratio(t.hLimit, 3);

  const instruments: { key: string; label: string; dial: React.ReactNode }[] = [
    {
      key: "horizon",
      label: "ORIENTACIÓN",
      dial: (
        <Horizon
          angle={t.angle}
          aria={`Orientación ${Math.round(t.angle)} grados`}
        />
      ),
    },
    {
      key: "alt",
      label: "ALTITUD",
      dial: (
        <Dial
          value={altRatio}
          readout={t.altitude.toFixed(0)}
          aria={`Altitud ${t.altitude.toFixed(1)}`}
        />
      ),
    },
    {
      key: "vspeed",
      label: "CAÍDA",
      dial: (
        <Dial
          value={vRatio}
          readout={t.vSpeed.toFixed(1)}
          dangerArc={[dangerV, 1]}
          over={t.vSpeed > t.vLimit}
          aria={`Velocidad de descenso ${t.vSpeed.toFixed(2)}`}
        />
      ),
    },
    {
      key: "hspeed",
      label: "LATERAL",
      dial: (
        <Dial
          value={hRatio}
          readout={t.hSpeed.toFixed(1)}
          dangerArc={[dangerH, 1]}
          over={t.hSpeed > t.hLimit}
          aria={`Velocidad lateral ${t.hSpeed.toFixed(2)}`}
        />
      ),
    },
    {
      key: "fuel",
      label: "COMBUSTIBLE",
      dial: (
        <Dial
          value={fuelRatio}
          readout={Math.round(t.fuel).toString()}
          dangerArc={[0, 0.25]}
          over={fuelRatio <= 0.25}
          aria={`Combustible ${Math.round(t.fuel)} de ${Math.round(t.fuelMax)}`}
        />
      ),
    },
  ];

  return (
    <PanelDefsWrapper>
      <div
        aria-label="Instrumentos de vuelo"
        className="game-hud pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-2 pb-2 sm:px-4 sm:pb-3"
      >
        <div className="gauge-panel relative px-3 py-3 sm:px-5 sm:py-4">
          {/* tornillos avellanados */}
          <span className="gauge-rivet absolute left-1.5 top-1.5" aria-hidden />
          <span className="gauge-rivet absolute right-1.5 top-1.5" aria-hidden />
          <span
            className="gauge-rivet absolute bottom-1.5 left-1.5"
            aria-hidden
          />
          <span
            className="gauge-rivet absolute bottom-1.5 right-1.5"
            aria-hidden
          />

          <div className="flex items-start gap-2 sm:gap-4">
            {instruments.map((item) => (
              <div
                key={item.key}
                className="flex flex-col items-center gap-1.5 sm:gap-2"
              >
                {item.dial}
                <span className="gauge-plate px-1.5 py-1 text-[0.5rem] sm:px-2 sm:py-1 sm:text-[0.55rem] lg:text-[0.6rem]">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PanelDefsWrapper>
  );
}

/** Los degradados viven en el documento aunque el panel no se vea. */
function PanelDefsWrapper({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PanelDefs />
      {children}
    </>
  );
}
