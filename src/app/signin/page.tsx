"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { signIn } from "@/lib/session";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  /* El hero enlaza aquí con `?mode=register` para abrir el
     formulario de registro directamente. */
  const [register, setRegister] = useState(
    searchParams.get("mode") === "register",
  );
  const [callsign, setCallsign] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const inputClass =
    "hud w-full border border-vector-line bg-transparent px-3 py-2.5 text-vector outline-none transition-colors focus:border-neon/70";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-16 sm:px-8">
      <div className="wire glow-ring p-6 sm:p-8">
        <h1 className="hud glow-text">
          {register ? "CREATE ACCOUNT" : "SIGN IN"}
        </h1>
        <p className="hud mt-2 text-vector-mid">
          {register ? "NEW PILOT ACCOUNT" : "PILOT ACCOUNT"}
        </p>

        <form
          className="mt-6"
          onSubmit={(event) => {
            event.preventDefault();
            /* El nombre de llamada solo se pide al registrarse, así
               que al entrar con una cuenta ya creada la sesión se
               abre con el correo. */
            signIn(callsign || email);
            /* Tras entrar se va al selector de modos, no al perfil:
               el CTA que trajo aquí era jugar. */
            router.push("/game");
          }}
        >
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
                    type="text"
                    required={register}
                    tabIndex={register ? 0 : -1}
                    value={callsign}
                    onChange={(event) => setCallsign(event.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>
            </div>
          </div>

          <label className="mt-5 block space-y-2">
            <span className="hud text-vector-dim">EMAIL</span>
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="mt-5 block space-y-2">
            <span className="hud text-vector-dim">PASSWORD</span>
            <input
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass}
            />
          </label>

          <button
            type="submit"
            className="hud mt-7 w-full cursor-pointer border-2 border-neon bg-neon py-3 font-semibold text-void shadow-[0_0_22px_var(--glow-mid)] transition-colors duration-300 hover:bg-void hover:text-neon"
          >
            {register ? "CREATE ACCOUNT" : "SIGN IN"}
          </button>

          <div className="mt-6 border-t border-vector-line pt-5 text-center">
            <button
              type="button"
              onClick={() => setRegister((value) => !value)}
              className="hud cursor-pointer text-vector-dim underline-offset-4 transition-colors hover:text-neon hover:underline"
            >
              {register ? "HAVE AN ACCOUNT? SIGN IN" : "NO ACCOUNT? REGISTER"}
            </button>
          </div>
        </form>
      </div>

      <div className="mt-6 text-center">
        <Link
          href="/"
          className="hud text-vector-dim transition-colors hover:text-neon"
        >
          BACK TO GAME
        </Link>
      </div>
    </main>
  );
}

/* `useSearchParams` exige un Suspense alrededor en el App Router. */
export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
