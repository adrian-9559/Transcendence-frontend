"use client";

import { themes } from "@/data/themes";
import { EYE_LOOKS, EYE_SHAPES, type EyeLook, type EyeShape } from "@/data/eye";
import { Watcher, EyeMark, ShapeMark } from "@/components/eye-tracker";
import { useSettings, type SettingsSync } from "@/components/settings-provider";

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border border-vector-line">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-vector-line px-4 py-3">
        <h2 className="hud glow-text">{title}</h2>
        <p className="hud text-vector-mid">{hint}</p>
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function ThemeSwatches() {
  const { theme, setTheme } = useSettings();

  return (
    <div
      role="radiogroup"
      aria-label="Color de tema"
      className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
    >
      {themes.map((item) => {
        const selected = item.id === theme;

        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={selected}
            data-state={selected ? "selected" : undefined}
            onClick={() => setTheme(item.id)}
            /* el color de la tarjeta, para que el hover y la selección
               se pinten con el suyo y no con el del tema que esté
               puesto. Y como ese tono es también el del círculo de
               muestra, el relleno de la elegida tiene que ser un velo
               y no el color entero, o el círculo se pierde dentro. */
            style={{ "--sw": item.neon } as React.CSSProperties}
            className="pick-card hud flex cursor-pointer flex-col items-center gap-2 border px-3 py-3"
          >
            <span
              aria-hidden
              className="swatch-dot h-6 w-6 rounded-full border border-white/15"
              style={{ background: item.neon }}
            />
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function MotionToggle() {
  const { reduceMotion, setReduceMotion } = useSettings();

  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 border border-vector-line px-4 py-3 transition-colors hover:border-neon/60">
      <span className="min-w-0">
        <span className="hud block text-vector">REDUCIR MOVIMIENTO</span>
        <span className="hud mt-1 block text-vector-mid">
          DESACTIVA PARPADEO, TRANSICIONES Y DESPLAZAMIENTO SUAVE
        </span>
      </span>

      <input
        type="checkbox"
        checked={reduceMotion}
        onChange={(event) => setReduceMotion(event.target.checked)}
        className="h-5 w-5 shrink-0 cursor-pointer accent-[var(--color-neon)]"
      />
    </label>
  );
}

function Choice<T extends string>({
  options,
  value,
  onChange,
  columns,
  mark,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  columns: string;
  /* what the button shows above its name: the mark the option turns
     the watcher into, so the choice is a picture and not a word */
  mark?: (option: T) => React.ReactNode;
}) {
  return (
    <div
      role="radiogroup"
      className={`grid gap-2 ${columns}`}
    >
      {options.map((option) => {
        const selected = option === value;

        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            data-state={selected ? "selected" : undefined}
            onClick={() => onChange(option)}
            className="pick-card hud-chip flex cursor-pointer flex-col items-center gap-1.5 border px-1 py-2"
          >
            {mark?.(option)}
            {option}
          </button>
        );
      })}
    </div>
  );
}

function Avatar() {
  const { eyeShape, eyeLook, setEyeShape, setEyeLook } = useSettings();

  return (
    <Section
      title="AVATAR"
      hint="OJO QUE SIGUE EL CURSOR"
    >
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        {/* bigger than the dock's mark because this one is being
            judged rather than used */}
        <div className="eyt-preview shrink-0 self-center">
          <Watcher size={120} shape={eyeShape} eyes={eyeLook} within="body" />
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="space-y-2">
            <p className="hud hud-label">FORMA</p>
            <Choice
              options={EYE_SHAPES}
              value={eyeShape}
              onChange={(next) => setEyeShape(next as EyeShape)}
              columns="grid-cols-3 sm:grid-cols-4 lg:grid-cols-5"
              mark={(option) => <ShapeMark shape={option} className="h-7 w-7" />}
            />
          </div>

          <div className="space-y-2">
            <p className="hud hud-label">OJOS</p>
            <Choice
              options={EYE_LOOKS}
              value={eyeLook}
              onChange={(next) => setEyeLook(next as EyeLook)}
              columns="grid-cols-3 sm:grid-cols-4 lg:grid-cols-5"
              mark={(option) => <EyeMark look={option} className="h-7 w-11" />}
            />
          </div>
        </div>
      </div>
    </Section>
  );
}

/**
 * Dónde se guarda lo que hay en pantalla ahora mismo.
 *
 * No es un adorno: antes de que existiera el backend, todo esto vivía
 * en este navegador y la línea decía tal cual. Con la fila `profiles`
 * del backend la respuesta depende de si hay sesión —sin cuenta no hay
 * a quién guardárselo— y de si el último cambio ha llegado ya, que es lo
 * que `sync` cuenta.
 */
const STORAGE_LABEL: Record<SettingsSync, string> = {
  local: "LOCAL",
  saving: "SAVING",
  synced: "ACCOUNT",
  error: "NOT SAVED",
};

export function SettingsPanel() {
  const { theme, reduceMotion, reset, sync } = useSettings();
  const active = themes.find((item) => item.id === theme) ?? themes[0];

  return (
    <div className="space-y-6">
      <Section title="COLOR DE TEMA" hint={`${themes.length} ACENTOS NEON`}>
        <ThemeSwatches />
      </Section>

      <Section title="MOVIMIENTO" hint="ACCESIBILIDAD">
        <MotionToggle />
      </Section>

      <Avatar />

      <div className="flex flex-wrap items-center justify-between gap-4 border border-vector-line px-4 py-3">
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <div>
            <dt className="hud hud-label">THEME</dt>
            <dd className="hud glow-text mt-1">{active.label}</dd>
          </div>
          <div>
            <dt className="hud hud-label">MOTION</dt>
            <dd className="hud hud-value mt-1">
              {reduceMotion ? "REDUCED" : "FULL"}
            </dd>
          </div>
          <div>
            <dt className="hud hud-label">STORAGE</dt>
            <dd
              /* `error` es el único que se pinta distinto: los otros
                 son estados normales y ponerlos en alarma cada vez que
                 se guarda sería ruido que nadie lee. `--color-alert` y
                 no el acento del tema, porque un fallo de red no es un
                 color que el usuario haya elegido. */
              className={`hud hud-value mt-1 ${sync === "error" ? "text-alert" : ""}`}
            >
              {STORAGE_LABEL[sync]}
            </dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={reset}
          className="hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
        >
          RESET DEFAULTS
        </button>
      </div>
    </div>
  );
}
