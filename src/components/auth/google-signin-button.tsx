"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { googleSignInAction } from "@/app/actions/auth";

/**
 * Botón "Sign in with Google" (Google Identity Services).
 *
 * Flujo: GIS devuelve un `idToken` de un solo uso -> se canjea en el
 * servidor (`googleSignInAction` -> `POST /api/auth/google`) -> se abre
 * la misma cookie `ll.session` que el login con contraseña. El `idToken`
 * no se guarda: tras el canje no sirve para nada.
 *
 * Client Component porque GIS vive en `window.google` y el callback es
 * JS puro. La sesión, en cambio, se crea en el servidor para que el
 * `refreshToken` no pase por el bundle del navegador.
 */

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: Record<string, string>,
          ) => void;
        };
      };
    };
  }
}

const GIS_SRC = "https://accounts.google.com/gsi/client";

function loadGis(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${GIS_SRC}"]`,
  );

  if (existing) {
    if (existing.dataset.loaded === "true") return Promise.resolve();

    return new Promise((resolve, reject) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("gis-load")), {
        once: true,
      });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => reject(new Error("gis-load"));
    document.head.appendChild(script);
  });
}

export function GoogleSignInButton({ next }: { next: string }) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
  const buttonRef = useRef<HTMLDivElement>(null);
  const [gisFailed, setGisFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!clientId) return;

    let cancelled = false;

    loadGis()
      .then(() => {
        if (cancelled || !buttonRef.current || !window.google) return;

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            const idToken = response.credential;

            if (!idToken) {
              setError("Could not sign in with Google, try again");
              return;
            }

            setError(null);
            startTransition(async () => {
              const result = await googleSignInAction(idToken);

              if (result.error) {
                setError(result.error);
                return;
              }

              window.location.assign(next);
            });
          },
        });

        window.google.accounts.id.renderButton(buttonRef.current, {
          theme: "outline",
          size: "large",
          text: "signin_with",
          width: "320",
        });
      })
      .catch(() => {
        if (!cancelled) setGisFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, next]);

  if (!clientId) {
    return (
      <p role="note" className="hud mt-5 border border-vector-line px-3 py-2.5 text-center text-vector-dim">
        GOOGLE SIGN-IN IS NOT CONFIGURED
      </p>
    );
  }

  return (
    <div className="mt-5">
      <div
        className="flex items-center gap-3"
        aria-hidden={isPending ? undefined : false}
      >
        <span className="h-px flex-1 bg-vector-line" />
        <span className="hud text-vector-dim !text-[0.7rem]">OR</span>
        <span className="h-px flex-1 bg-vector-line" />
      </div>

      <div className="mt-4 flex justify-center">
        <div
          ref={buttonRef}
          aria-busy={isPending}
          className={isPending ? "pointer-events-none opacity-60" : undefined}
        />
      </div>

      {isPending && (
        <p role="status" className="hud mt-3 text-center text-vector-dim">
          SIGNING IN WITH GOOGLE…
        </p>
      )}

      {(gisFailed || error) && (
        <p
          role="alert"
          className="hud mt-3 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {error ?? "Could not load Google sign-in, try again"}
        </p>
      )}
    </div>
  );
}
