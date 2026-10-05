"use client";

import { useActionState, useState } from "react";
import { signInAction, type SignInState } from "@/app/actions/auth";

/**
 * El formulario de entrada.
 *
 * Es un Client Component porque usa `useActionState`: de ahí salen las
 * dos cosas que el enunciado pide —el estado de carga, que es el tercer
 * valor que devuelve el hook y viene gratis con `pending`, y el error,
 * que la Action devuelve como estado en vez de lanzar. Ninguna de las
 * dos necesita que el componente lleve la cuenta por su cuenta.
 *
 * La página que lo contiene es un Server Component y le pasa `next`
 * desde la query string. Leerla aquí con `useSearchParams` obligaría a
 * envolver el formulario en `<Suspense>` solo para no romper el
 * prerenderizado, y no compensa por un parámetro.
 */

const inputClass =
  "hud w-full border border-vector-line bg-transparent px-3 py-2.5 text-vector outline-none transition-colors focus:border-neon/70 disabled:opacity-50";

/* El estado inicial de `useActionState`. Va aquí y no en el archivo de
   la Action porque ese archivo es "use server", y un "use server" solo
   puede exportar funciones async: un objeto—even este— rompe la
   compilación. */
const IDLE: SignInState = { error: null };

export function SignInForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(
    signInAction,
    IDLE,
  );
  const [register, setRegister] = useState(false);

  /* El backend solo expone `POST /api/auth/login`: no hay registro. La
     pestaña se conserva porque es parte de la pantalla, pero el botón
     no puede prometer una cuenta que nadie va a crear —mandar un
     usuario nuevo a un login que solo puede fallar sería darle un 401
     como respuesta a un formulario de alta—. Se avisa en su lugar y se
     ofrece el camino que sí funciona. */
  const creating = register;

  return (
    <>
      <h1 className="hud glow-text">
        {register ? "CREATE ACCOUNT" : "SIGN IN"}
      </h1>
      <p className="hud mt-2 text-vector-mid">
        {register ? "NEW PILOT ACCOUNT" : "PILOT ACCOUNT"}
      </p>

      <form className="mt-6" action={formAction}>
      <input type="hidden" name="next" value={next} />

      <div
        className={`grid transition-[grid-template-rows] duration-500 ease-out ${
          register ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div
            className={`transition-all duration-500 ease-out ${
              register
                ? "translate-y-0 opacity-100"
                : "-translate-y-2 opacity-0"
            }`}
          >
            <label className="mt-5 block space-y-2">
              <span className="hud text-vector-dim">USERNAME</span>
              <input
                name="username"
                type="text"
                required={register}
                tabIndex={register ? 0 : -1}
                disabled={!register}
                className={inputClass}
              />
            </label>
          </div>
        </div>
      </div>

      <label className="mt-5 block space-y-2">
        <span className="hud text-vector-dim">EMAIL</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={inputClass}
        />
      </label>

      <label className="mt-5 block space-y-2">
        <span className="hud text-vector-dim">PASSWORD</span>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={inputClass}
        />
      </label>

      {state.error && (
        <p
          role="alert"
          className="hud mt-5 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {state.error}
        </p>
      )}

      {creating && (
        <p className="hud mt-5 border border-vector-line px-3 py-2.5 text-vector-mid">
          ACCOUNT CREATION IS NOT AVAILABLE YET — SIGN IN WITH AN EXISTING PILOT
        </p>
      )}

      <button
        type="submit"
        disabled={pending || creating}
        className="hud mt-7 w-full cursor-pointer border-2 border-neon bg-neon py-3 font-semibold text-void shadow-[0_0_22px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-neon disabled:hover:text-void"
      >
        {pending ? "SIGNING IN…" : creating ? "CREATE ACCOUNT" : "SIGN IN"}
      </button>

      <div className="mt-6 border-t border-vector-line pt-5 text-center">
        <button
          type="button"
          disabled={pending}
          onClick={() => setRegister((value) => !value)}
          className="hud cursor-pointer text-vector-dim underline-offset-4 transition-colors hover:text-neon hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {register ? "HAVE AN ACCOUNT? SIGN IN" : "NO ACCOUNT? REGISTER"}
        </button>
      </div>
      </form>
    </>
  );
}