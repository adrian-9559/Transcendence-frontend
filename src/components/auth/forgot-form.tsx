"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import {
  requestRecoveryAction,
  type RecoveryState,
} from "@/app/actions/auth";
import { EMAIL_MAX_LENGTH } from "@/lib/input-validation";

/* Misma cara que `signin-form.tsx`: `hud` sin su mayúscula forzada para
   no borrar la caja del correo. */
const inputClass =
  "pixel-case auth-input w-full normal-case bg-transparent px-3 py-2.5 !text-[0.75rem] text-vector disabled:opacity-50";

const IDLE: RecoveryState = { error: null, notice: null };

export function ForgotForm() {
  const { t, tm } = useLanguage();
  const [state, formAction, pending] = useActionState(
    requestRecoveryAction,
    IDLE,
  );

  return (
    <div className="wire bg-void p-5 sm:p-8">
      <h1 className="login-heading hud glow-text w-full text-center !text-[1rem]">
        {t("auth.forgotTitle")}
      </h1>
      <p className="hud blink mt-2 w-full text-center text-vector-mid">
        {t("auth.recoveryLink")}
      </p>

      <form action={formAction} autoComplete="on">
        <label className="mt-5 block space-y-2">
          <span className="hud text-vector-dim !text-[0.7rem]">
            {t("auth.emailAddress")}
          </span>
          <input
            id="email"
            name="email"
            type="email"
            required
            maxLength={EMAIL_MAX_LENGTH}
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={inputClass}
          />
        </label>

        {state.error && (
          <p
            role="alert"
            className="hud mt-5 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
          >
            {tm(state.error)}
          </p>
        )}

        {state.notice && (
          <p
            role="status"
            className="hud mt-5 border border-neon/50 bg-neon/10 px-3 py-2.5 text-neon-soft"
          >
            {tm(state.notice)}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="hud mt-7 w-full cursor-pointer border-2 border-neon bg-neon py-3 font-semibold text-void shadow-[0_0_22px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-neon disabled:hover:text-void"
        >
          {pending ? t("auth.sendingLink") : t("auth.sendLink")}
        </button>
      </form>

      <div className="mt-6 border-t border-vector-line pt-5 text-center">
        <Link
          href="/signin"
          className="hud text-vector-dim underline-offset-4 transition-colors hover:text-neon hover:underline"
        >
          {t("auth.backToSignIn")}
        </Link>
      </div>
    </div>
  );
}
