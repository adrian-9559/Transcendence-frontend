"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOutAction } from "@/app/actions/auth";
import { EYE_LOOKS, EYE_SHAPES, type EyeLook, type EyeShape } from "@/data/eye";
import { EyeMark, ShapeMark, Watcher } from "@/components/eye-tracker";
import { PilotAvatar } from "@/components/pilot-avatar";
import { useSettings, type SettingsSync } from "@/components/settings-provider";
import type { SessionUser } from "@/lib/session-keys";

/** El identificador del backend es un UUID: se agrupa para que se lea.
    Gemelo del que había en la página —vive aquí porque la página es de
    servidor y su fichero no se puede importar desde un cliente. */
function prettyId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 4)}…${id.slice(-4)}` : id;
}

/** El nombre recortado, o el motivo por el que no vale. Misma regla que
    el registro y que la ruta puente: el backend lo exige de 1 a 50 ya
    recortado. */
function checkName(value: string): string | null {
  const name = value.trim();
  if (name.length === 0) return "WRITE A NAME";
  if (name.length > 50) return "50 CHARACTERS MAX";
  return null;
}

/* El avatar se guarda solo al elegirlo —igual que en /settings— así que
   aquí solo se cuenta en qué punto está ese guardado. */
const AVATAR_SYNC: Record<SettingsSync, string> = {
  local: "LOCAL",
  saving: "SAVING",
  synced: "SAVED",
  error: "NOT SAVED",
};

const secondaryButton =
  "hud cursor-pointer border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon";

function Picker<T extends string>({
  label,
  options,
  value,
  onChange,
  columns,
  mark,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  columns: string;
  mark: (option: T) => React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="hud hud-label">{label}</p>
      <div role="radiogroup" aria-label={label} className={`grid gap-2 ${columns}`}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={option === value}
            data-state={option === value ? "selected" : undefined}
            onClick={() => onChange(option)}
            className="pick-card hud-chip flex cursor-pointer flex-col items-center gap-1.5 border px-1 py-2"
          >
            {mark(option)}
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * La ficha de identidad del perfil, con su edición dentro.
 *
 * En reposo es lo que siempre fue: avatar, nombre, correo e ID. EDIT
 * abre el modo edición en el mismo sitio: el nombre se edita en un
 * campo con SAVE y CANCEL, y el avatar se elige por forma y ojos con
 * vista previa en vivo.
 *
 * Los dos guardados no funcionan igual y no se finge que sí. El avatar
 * usa el store de ajustes —se aplica al elegirlo y viaja al backend con
 * su debounce y su reintento, como en /settings—. El nombre va por su
 * propia ruta (`PATCH /api/auth/profile`) con SAVE explícito, porque un
 * campo de texto no se guarda solo a cada tecla. El correo y el ID no
 * se tocan: son la identidad de la cuenta.
 */
export function ProfileEditor({ user }: { user: SessionUser }) {
  const router = useRouter();
  const { eyeShape, eyeLook, setEyeShape, setEyeLook, sync } = useSettings();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name ?? "");
  /* Lo que se enseña, que tras un SAVE ya no es la prop: la página es
     de servidor y su `user` no cambia hasta la siguiente navegación,
     así que el valor recién guardado vive aquí hasta entonces. */
  const [shownName, setShownName] = useState<string | null>(user.name);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const title = shownName || user.email || "PILOT";

  function openEditor() {
    setName(shownName ?? "");
    setStatus(null);
    setFailed(false);
    setEditing(true);
  }

  async function saveName() {
    const invalid = checkName(name);

    if (invalid) {
      setStatus(invalid);
      setFailed(true);
      return;
    }

    const trimmed = name.trim();

    if (trimmed === (shownName ?? "")) {
      setStatus("SAVED");
      setFailed(false);
      return;
    }

    setSaving(true);
    setStatus(null);
    setFailed(false);

    try {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: unknown;
        } | null;
        throw new Error(
          typeof body?.error === "string" ? body.error : "THE NAME COULD NOT BE SAVED",
        );
      }

      setShownName(trimmed);
      setStatus("SAVED");
      /* La página es de servidor: se vuelve a pedir para que el resto
         —dock, ajustes— lea el nombre nuevo, no el de la prop vieja. */
      router.refresh();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "THE NAME COULD NOT BE SAVED",
      );
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-6 lg:min-w-0 lg:flex-1">
        <PilotAvatar size={80} />

        <div className="min-w-0 space-y-2">
          <h1 className="pixel-case truncate text-base leading-relaxed text-vector sm:text-lg">
            {title}
          </h1>
          {/* El correo solo se repite cuando el titular es otra cosa:
             si no hay nombre, el título ya es el correo y ponerlo
             debajo sería la misma línea dos veces. */}
          {shownName && user.email && (
            <p className="pixel-case truncate text-xs text-vector sm:text-sm">
              {user.email}
            </p>
          )}
          <p className="hud text-vector-mid">ID {prettyId(user.id)}</p>
          {/* Salir vive aquí, al lado de editar, porque su dueño lo ha
              pedido así: dos botones secundarios juntos, con hueco entre
              ellos, y el peligro de verdad (borrar) lejos y con
              confirmación. */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={openEditor} className={secondaryButton}>
              EDIT PROFILE
            </button>
            <form action={signOutAction}>
              <button type="submit" className={secondaryButton}>
                SIGN OUT
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-editing="true" className="lg:min-w-0 lg:flex-1">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        {/* Como la vista previa de /settings: el marco del watcher es
            de 200px y la bola pequeña flotaba en aire. */}
        <div className="shrink-0 self-center [--eyt-size:120px] [&_.eyt]:size-[132px] sm:self-auto">
          <Watcher size={120} shape={eyeShape} eyes={eyeLook} within="main" />
        </div>

        <div className="w-full min-w-0 flex-1 space-y-2">
          <label htmlFor="profile-name" className="hud hud-label block">
            CALLSIGN
          </label>
          <input
            id="profile-name"
            type="text"
            value={name}
            maxLength={50}
            autoComplete="nickname"
            onChange={(event) => setName(event.target.value)}
            /* Ni a todo lo ancho ni arbitrario: 54ch caben los 50 del
               límite más el tracking, y ni uno más. */
            className="pixel-case w-full max-w-[54ch] border border-vector-line bg-void px-3 py-2 text-lg tracking-[0.08em] text-vector placeholder:text-vector-off focus:border-neon/60 focus:outline-none"
          />
          <p className="hud text-vector-mid">ID {prettyId(user.id)}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={saveName}
              disabled={saving}
              className={`${secondaryButton} disabled:cursor-wait disabled:opacity-50`}
            >
              {saving ? "SAVING" : "SAVE NAME"}
            </button>
            <button
              type="button"
              onClick={() => {
                setName(shownName ?? "");
                setStatus(null);
                setFailed(false);
              }}
              className={secondaryButton}
            >
              CANCEL
            </button>
          </div>
          {status && (
            <p
              aria-live="polite"
              className={`hud ${failed ? "text-alert" : "glow-text"}`}
            >
              {status}
            </p>
          )}
        </div>
      </div>

      {/* El avatar no tiene SAVE: se aplica al elegirlo, como en
          /settings, y su guardado lo cuenta la línea de abajo. Las dos
          rejillas van lado a lado en cuanto hay sitio: apiladas a todo
          lo ancho de la tarjeta, cada tarjeta se estiraba hasta parecer
          otro panel. */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Picker
          label="SHAPE"
          options={EYE_SHAPES}
          value={eyeShape}
          onChange={(next) => setEyeShape(next as EyeShape)}
          columns="grid-cols-3"
          mark={(option) => <ShapeMark shape={option} className="h-7 w-7" />}
        />
        <Picker
          label="EYES"
          options={EYE_LOOKS}
          value={eyeLook}
          onChange={(next) => setEyeLook(next as EyeLook)}
          columns="grid-cols-3"
          mark={(option) => <EyeMark look={option} className="h-7 w-11" />}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p className="hud text-vector-mid">
          AVATAR APPLIES ON SELECT ·{" "}
          <span className={sync === "error" ? "text-alert" : "text-vector"}>
            {AVATAR_SYNC[sync]}
          </span>
        </p>
        <button type="button" onClick={() => setEditing(false)} className={secondaryButton}>
          DONE
        </button>
      </div>
    </div>
  );
}
