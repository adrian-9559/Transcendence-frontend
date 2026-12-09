"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import {
  resetPasswordAction,
  type ResetState,
} from "@/app/actions/auth";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
  PASSWORD_RULES,
  passwordHint,
  satisfiesRule,
} from "@/lib/password";

const inputClass =
  "pixel-case auth-input w-full normal-case bg-transparent px-3 py-2.5 !text-[0.75rem] text-vector disabled:opacity-50";

const IDLE: ResetState = { error: null, notice: null, needsResend: false };

function RevealToggle({
  shown,
  onToggle,
  inputId,
}: {
  shown: boolean;
  onToggle: () => void;
  inputId: string;
}) {
  const Icon: LucideIcon = shown ? EyeOff : Eye;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={shown}
      aria-controls={inputId}
      title={shown ? "Hide password" : "Show password"}
      className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center text-vector-dim transition-colors hover:text-neon focus-visible:text-neon"
    >
      <Icon size={18} strokeWidth={2} aria-hidden />
      <span className="sr-only">{shown ? "Hide password" : "Show password"}</span>
    </button>
  );
}

export function ResetForm() {
  /* El enlace de Supabase aterriza con la sesión en el fragmento
     (`#access_token=…&type=recovery`). El servidor nunca ve el hash, así
     que el primer render —servidor y cliente— pinta "CHECKING LINK…" y el
     token se resuelve solo en el efecto de montaje: leerlo durante el
     render rompería la hidratación (el HTML del servidor no puede
     conocerlo). El guard evita releer en el re-montaje de StrictMode (dev): el primer
     pase ya limpió el fragmento y el segundo lo encontraría vacío,
     invalidando un enlace válido. Y se limpia con `replaceState` y no con
     `window.location.hash = ""` para no disparar navegación por hash del
     router. */
  const [token, setToken] = useState<string | null>(null);
  const [tokenChecked, setTokenChecked] = useState(false);
  const parsedRef = useRef(false);

  useEffect(() => {
    if (parsedRef.current) return;
    parsedRef.current = true;

    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get("access_token");
    const hashError = params.get("error");

    /* Limpieza en dos tiempos: inmediata y diferida. El router restaura
       su URL canónica (con fragmento) al sincronizar tras hidratar, así
       que un `replaceState` solo en el montaje lo revierte; el diferido
       corre cuando el router ya se asentó y pega. `replaceState` no
       dispara navegación ni `hashchange`.
       Sin cleanup a propósito: en dev, el re-montaje de StrictMode
       cancelaría el diferido y el hash quedaría; el guard de pathname
       hace inofensivo que dispare tras navegar fuera. */
    const clean = window.location.pathname + window.location.search;

    window.history.replaceState(null, "", clean);

    setTimeout(() => {
      if (
        window.location.hash &&
        window.location.pathname + window.location.search === clean
      ) {
        window.history.replaceState(null, "", clean);
      }
    }, 500);

    setToken(!hashError && accessToken ? accessToken : null);
    setTokenChecked(true);
  }, []);

  const [shown, setShown] = useState({ password: false, confirm: false });
  const [password, setPassword] = useState("");
  const [showPasswordIssues, setShowPasswordIssues] = useState(false);
  const [state, formAction, pending] = useActionState(
    resetPasswordAction,
    IDLE,
  );

  const invalidPasswordRules = showPasswordIssues
    ? PASSWORD_RULES.filter((rule) => !satisfiesRule(rule, password))
    : [];
  const passwordInvalid = invalidPasswordRules.length > 0;
  const done = state.notice !== null;

  if (!tokenChecked) {
    return (
      <div className="wire bg-void p-6 sm:p-8">
        <h1 className="login-heading hud glow-text w-full text-center !text-[1rem]">
          NEW PASSWORD
        </h1>
        <p className="hud mt-5 w-full text-center text-vector-dim">
          CHECKING LINK…
        </p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="wire bg-void p-6 sm:p-8">
        <h1 className="login-heading hud glow-text w-full text-center !text-[1rem]">
          NEW PASSWORD
        </h1>
        <p
          role="alert"
          className="hud mt-5 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          THIS LINK IS INVALID OR EXPIRED, REQUEST A NEW ONE
        </p>
        <div className="mt-6 text-center">
          <Link
            href="/forgot-password"
            className="hud cursor-pointer border-2 border-neon bg-neon px-6 py-3 font-semibold text-void transition-colors duration-300 hover:bg-void hover:text-neon"
          >
            REQUEST NEW LINK
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wire bg-void p-6 sm:p-8">
      <h1 className="login-heading hud glow-text w-full text-center !text-[1rem]">
        NEW PASSWORD
      </h1>

      {done ? (
        <>
          <p
            role="status"
            className="hud mt-5 border border-neon/50 bg-neon/10 px-3 py-2.5 text-neon-soft"
          >
            {state.notice}
          </p>
          <div className="mt-6 text-center">
            <Link
              href="/signin"
              className="hud cursor-pointer border-2 border-neon bg-neon px-6 py-3 font-semibold text-void transition-colors duration-300 hover:bg-void hover:text-neon"
            >
              BACK TO SIGN IN
            </Link>
          </div>
        </>
      ) : (
        <form
          action={formAction}
          autoComplete="on"
          onInvalidCapture={(event) => {
            const submittedPassword = new FormData(
              event.currentTarget,
            ).get("newPassword");
            setPassword(
              typeof submittedPassword === "string" ? submittedPassword : "",
            );
            setShowPasswordIssues(true);
          }}
          onSubmit={() => setShowPasswordIssues(false)}
        >
          <input type="hidden" name="token" value={token} />

          <div className="mt-5 space-y-2">
            <label
              htmlFor="newPassword"
              className="hud block text-vector-dim !text-[0.7rem]"
            >
              NEW PASSWORD
            </label>
            <div className="relative">
              <input
                id="newPassword"
                name="newPassword"
                type={shown.password ? "text" : "password"}
                required
                maxLength={PASSWORD_MAX_LENGTH}
                minLength={PASSWORD_MIN_LENGTH}
                pattern={PASSWORD_PATTERN}
                autoComplete="new-password"
                aria-invalid={passwordInvalid}
                aria-describedby={passwordInvalid ? "password-issues" : undefined}
                className={`${inputClass} pr-11`}
              />
              <RevealToggle
                inputId="newPassword"
                shown={shown.password}
                onToggle={() =>
                  setShown((current) => ({
                    ...current,
                    password: !current.password,
                  }))
                }
              />
            </div>

            {passwordInvalid && (
              <ul
                id="password-issues"
                aria-live="polite"
                className="space-y-1 pt-1"
              >
                {invalidPasswordRules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-center gap-2 text-[0.6875rem] uppercase tracking-[0.18em] text-alert-soft"
                  >
                    <span
                      aria-hidden
                      className="inline-block h-1 w-1 shrink-0 bg-current"
                    />
                    {passwordHint(rule)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-5 space-y-2">
            <label
              htmlFor="confirmPassword"
              className="hud block text-vector-dim !text-[0.7rem]"
            >
              CONFIRM NEW PASSWORD
            </label>
            <div className="relative">
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={shown.confirm ? "text" : "password"}
                required
                maxLength={PASSWORD_MAX_LENGTH}
                autoComplete="new-password"
                className={`${inputClass} pr-11`}
              />
              <RevealToggle
                inputId="confirmPassword"
                shown={shown.confirm}
                onToggle={() =>
                  setShown((current) => ({
                    ...current,
                    confirm: !current.confirm,
                  }))
                }
              />
            </div>
          </div>

          {state.error && (
            <p
              role="alert"
              className="hud mt-5 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
            >
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="hud mt-7 w-full cursor-pointer border-2 border-neon bg-neon py-3 font-semibold text-void shadow-[0_0_22px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-neon disabled:hover:text-void"
          >
            {pending ? "SAVING…" : "SAVE NEW PASSWORD"}
          </button>

          {state.needsResend && (
            <div className="mt-6 border-t border-vector-line pt-5 text-center">
              <Link
                href="/forgot-password"
                className="hud text-vector-dim underline-offset-4 transition-colors hover:text-neon hover:underline"
              >
                REQUEST NEW LINK
              </Link>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
