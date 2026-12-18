"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Script from "next/script";
import { googleSignInAction } from "@/app/actions/auth";
import { useLanguage } from "@/components/i18n/language-provider";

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
  const { t, tm } = useLanguage();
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

    mount.style.position = "absolute";
    mount.style.top = "0";
    mount.style.left = "0";
    mount.style.transformOrigin = "0 0";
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

    /* El botón de GIS no se puede pintar con el estilo del juego (va
       dentro de un iframe de Google). Así que se pinta invisible ENCIMA
       del botón de la casa: lo que se ve es nuestro y el clic lo recibe
       Google, que es quien abre su ventana y devuelve el `idToken`.
       En inglés y del ancho de la caja (GIS acepta de 200 a 400 px). */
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

    /* GIS mide 40 px de alto y como mucho 400 de ancho: se estira con
       `transform` hasta tapar el botón entero, sin huecos sin clic. */
    const cover = () => {
      const w = mount.offsetWidth;
      const h = mount.offsetHeight;

      if (!w || !h) return;
      mount.style.transform = `scale(${slot.clientWidth / w}, ${slot.clientHeight / h})`;
    };

    const observer = new ResizeObserver(cover);

    observer.observe(mount);
    observer.observe(slot);

    return () => {
      observer.disconnect();
      slot.innerHTML = "";
    };
  }, [clientId, gisReady, next]);

  if (!clientId) {
    return (
      <p role="note" className="hud mt-3 border border-vector-line px-3 py-2.5 text-center text-vector-dim">
        {t("auth.googleNotConfigured")}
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
      {/* `group`: el iframe invisible de Google está encima, así que el
          hover y el foco (Tab) le llegan a él; `group-hover` y
          `group-focus-within` los pasan al botón que se ve. */}
      <div
        aria-busy={isPending}
        className={`group relative ${isPending ? "pointer-events-none opacity-60" : ""}`}
      >
        <div
          aria-hidden="true"
          className="hud flex w-full items-center justify-center gap-2 border border-vector-line px-3.5 py-3 text-center text-vector transition-colors group-hover:border-neon group-hover:text-neon group-focus-within:border-neon group-focus-within:text-neon"
        >
          <GoogleMark />
          {t("auth.googleSignIn")}
        </div>
        <div
          ref={slotRef}
          className="absolute inset-0 overflow-hidden opacity-0 [color-scheme:light]"
        />
      </div>

      {isPending && (
        <p role="status" className="hud mt-3 text-center text-vector-dim">
          {t("auth.googleSigningIn")}
        </p>
      )}

      {(gisFailed || error) && (
        <p
          role="alert"
          className="hud mt-3 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
        >
          {error ? tm(error) : t("api.googleLoadFailed")}
        </p>
      )}
    </div>
  );
}

/** La «G» de Google en sus cuatro colores: sus normas de marca piden
    el logo original aunque el botón sea propio. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="16" height="16" className="shrink-0" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
