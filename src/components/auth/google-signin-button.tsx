"use client";

import { useLanguage } from "@/components/i18n/language-provider";

/**
 * Botón «Entrar con Google» en modo redirect (sin popup).
 *
 * Es un enlace normal a `/api/auth/google/start`, que guarda el
 * `state` en una cookie httpOnly y redirige a Google; Google vuelve a
 * `/api/auth/google/callback` con un `code` y allí se abre la cookie
 * `ll.session`. Nada de Google Identity Services ni de iframes: el
 * popup que GIS abría lo bloquean Safari, Brave Shields y cualquier
 * bloqueador, y el login moría en silencio (`[GSI_LOGGER]: Failed to
 * open popup window`). Un `<a>` no necesita permiso de ventana,
 * funciona con teclado y el foco le llega directamente.
 *
 * Client Component solo por el diccionario de idiomas. El client ID
 * es público (viaja en la URL de autorización) y solo se consulta
 * para pintar el aviso «no configurado» cuando falta.
 */
export function GoogleSignInButton({ next }: { next: string }) {
  const { t } = useLanguage();
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";

  if (!clientId) {
    return (
      <p role="note" className="hud mt-3 border border-vector-line px-3 py-2.5 text-center text-vector-dim">
        {t("auth.googleNotConfigured")}
      </p>
    );
  }

  return (
    <div className="mt-3">
      <a
        href={`/api/auth/google/start?next=${encodeURIComponent(next)}`}
        className="hud flex w-full items-center justify-center gap-2 border border-vector-line px-3.5 py-3 text-center text-vector transition-colors hover:border-neon hover:text-neon focus-visible:border-neon focus-visible:text-neon"
      >
        <GoogleMark />
        {t("auth.googleSignIn")}
      </a>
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
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19z" />
    </svg>
  );
}
