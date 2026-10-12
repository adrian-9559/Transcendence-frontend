"use client";

import { useState } from "react";
import { signOutAction } from "@/app/actions/auth";

const dangerButton =
  "hud cursor-pointer border border-alert px-4 py-2 text-alert transition-colors hover:bg-alert/10";

const secondaryButton =
  "hud cursor-pointer border border-vector-line px-4 py-2 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon";

/**
 * El borrado de la cuenta, en dos pasos y lejos de todo lo demás.
 *
 * Vive al fondo del perfil a propósito: al lado de EDIT PROFILE un clic
 * equivocado sale caro, y al lado de SIGN OUT se confunde con salir. El
 * primer clic solo arma la confirmación; el segundo borra de verdad. Y
 * tras el borrado se sale con la acción de siempre, porque una cuenta
 * que ya no existe no puede dejar una sesión puesta.
 */
export function DeleteAccountButton() {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function destroy() {
    setBusy(true);
    setError(null);

    const response = await fetch("/api/auth/account", { method: "DELETE" });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: unknown;
      } | null;
      setError(
        typeof body?.error === "string"
          ? body.error
          : "THE ACCOUNT COULD NOT BE DELETED",
      );
      setBusy(false);
      return;
    }

    /* La cuenta ya no existe: se sale. `redirect` no vuelve, así que no
       hay estado que limpiar después. */
    await signOutAction();
  }

  if (!armed) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="hud text-vector-dim">
          ERASES PILOT, SCORES AND HISTORY — NO UNDO
        </p>
        <button type="button" onClick={() => setArmed(true)} className={dangerButton}>
          DELETE ACCOUNT
        </button>
      </div>
    );
  }

  /* La misma fila que en reposo —texto a la izquierda, botones a la
     derecha— para que la confirmación no salte de lado. */
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="hud text-alert">
          THIS ERASES EVERYTHING TIED TO THIS ACCOUNT. THERE IS NO UNDO.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={destroy}
            disabled={busy}
            className={`${dangerButton} disabled:cursor-wait disabled:opacity-50`}
          >
            {busy ? "DELETING" : "YES, DELETE IT"}
          </button>
          <button
            type="button"
            onClick={() => {
              setArmed(false);
              setError(null);
            }}
            className={secondaryButton}
          >
            CANCEL
          </button>
        </div>
      </div>
      {error && (
        <p aria-live="polite" className="hud text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
