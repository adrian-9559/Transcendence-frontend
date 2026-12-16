"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Script from "next/script";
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
 *
 * El script de GIS se carga con `next/script` y no con un
 * `document.createElement("script")` a mano: un script colgado en
 * `<head>` a espaldas de React hace que React lo encuentre al
 * reconciliar y avise ("Encountered a script tag while rendering React
 * component..."). Registrado en Next, el script es suyo y no hay aviso.
 * Por el mismo motivo el botón se pinta en un nodo creado por efecto
 * (`mount`) y no directamente en el `div` de React: lo que GIS inyecte
 * ahí dentro no forma parte del árbol que React concilia.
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

export function GoogleSignInButton({ next }: { next: string }) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
  const slotRef = useRef<HTMLDivElement>(null);
  const [gisReady, setGisReady] = useState(false);
  const [gisFailed, setGisFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!clientId || !gisReady) return;

    const slot = slotRef.current;

    if (!slot || !window.google) {
      setGisFailed(true);
      return;
    }

    /* Nodo de montaje fuera de la conciliación de React: se crea y se
       destruye por efecto, así que los `<script>`/iframes que GIS
       inyecte al pintar el botón nunca aparecen como hijos de un
       componente React. Se vacía antes de pintar para que una
       re-inicialización (`next` distinto) no duplique botones. */
    slot.innerHTML = "";

    const mount = document.createElement("div");

    slot.appendChild(mount);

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

    /* Oscuro y en inglés para que encaje con el resto de la pantalla
       (si no, GIS usa el idioma del navegador). Mismo ancho que la caja:
       GIS acepta de 200 a 400 px y no se estira solo. */
    const width = Math.round(Math.min(400, Math.max(200, slot.clientWidth)));

    window.google.accounts.id.renderButton(mount, {
      theme: "filled_black",
      size: "large",
      text: "signin_with",
      shape: "rectangular",
      logo_alignment: "center",
      locale: "en",
      width: String(width),
    });

    return () => {
      slot.innerHTML = "";
    };
  }, [clientId, gisReady, next]);

  if (!clientId) {
    return (
      <p role="note" className="hud mt-3 border border-vector-line px-3 py-2.5 text-center text-vector-dim">
        GOOGLE SIGN-IN IS NOT CONFIGURED
      </p>
    );
  }

  return (
    <div className="mt-3">
      <Script
        src={GIS_SRC}
        strategy="afterInteractive"
        onLoad={() => setGisReady(true)}
        onError={() => setGisFailed(true)}
      />
      <div
        ref={slotRef}
        aria-busy={isPending}
        className={`flex w-full justify-center ${isPending ? "pointer-events-none opacity-60" : ""}`}
      />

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
