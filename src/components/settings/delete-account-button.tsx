"use client";

import { useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { signOutAction } from "@/app/actions/auth";

const dangerButton =
  "hud cursor-pointer border border-alert px-4 py-2 text-alert transition-colors hover:bg-alert/10";

const secondaryButton =
  "hud cursor-pointer border border-vector-line px-4 py-2 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon";

/**
 * El borrado de la cuenta, en dos pasos y lejos de todo lo demás.
 *
 * Vive en Ajustes, separado de las preferencias reversibles. El primer
 * clic solo arma la confirmación; el segundo borra de verdad. Tras el
 * borrado se sale con la acción de siempre, porque una cuenta que ya no
 * existe no puede dejar una sesión puesta.
 */
export function DeleteAccountButton() {
  const { t, tm } = useLanguage();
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
          ? tm(body.error)
          : t("settings.accountNotDeleted"),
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
          {t("settings.eraseHint")}
        </p>
        <button type="button" onClick={() => setArmed(true)} className={dangerButton}>
          {t("settings.deleteAccount")}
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
          {t("settings.eraseConfirm")}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={destroy}
            disabled={busy}
            className={`${dangerButton} disabled:cursor-wait disabled:opacity-50`}
          >
            {busy ? t("settings.deleting") : t("settings.yesDelete")}
          </button>
          <button
            type="button"
            onClick={() => {
              setArmed(false);
              setError(null);
            }}
            className={secondaryButton}
          >
            {t("race.cancel")}
          </button>
        </div>
      </div>
      {error && (
        <p aria-live="polite" className="hud text-alert">
          {tm(error)}
        </p>
      )}
    </div>
  );
}
