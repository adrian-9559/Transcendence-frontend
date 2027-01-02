import { NextResponse, type NextRequest } from "next/server";
import { hasSessionCookie, SESSION_COOKIE } from "@/lib/session";

/**
 * El filtro de entrada, antes de que una ruta llegue a renderizarse.
 *
 * Son dos redirecciones y ninguna consulta de base de datos, que es lo
 * que este archivo debe ser. El proxy se ejecuta en cada request
 * —incluidos los prefetch—, así que cualquier cosa lenta aquí se paga
 * en cada navegación y en cada enlace que el navegador decida
 * adelantar. Aquí solo se descifra la cookie en memoria, que son
 * nanosegundos.
 *
 * Y conviene ser claro sobre lo que esto NO es: no es la protección de
 * las páginas privadas. Esto aparta a quien no tiene nada que enseñar,
 * pero un guard de navegación se puede esquivar —una petición directa,
 * una navegación sin pasar por aquí— y la comprobación que de verdad
 * protege datos está en `dal.ts`, contra el backend. Este archivo es la
 * capa rápida y cómoda; el DAL es la puerta. Si algún día se eliminara
 * este, las páginas privadas seguirían cerradas.
 */

/**
 * Rutas que exigen sesión. Anterior a una subruta: `/profile/x` también.
 *
 * `/game` no está: se puede jugar como invitado (PLAY AS GUEST). Sin
 * sesión la partida no se guarda y el modal de resultado lo dice.
 */
const PRIVATE = ["/profile", "/chat", "/friends", "/achievements", "/matches"];

/** Rutas sin sentido con sesión abierta: el login ya está hecho. */
const GUEST_ONLY = ["/signin", "/forgot-password", "/reset-password"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const signedIn = hasSessionCookie(request.cookies.get(SESSION_COOKIE)?.value);

  if (!signedIn && PRIVATE.some((route) => pathname.startsWith(route))) {
    const url = new URL("/signin", request.url);
    /* Se guarda dónde quería ir para devolverlo después. Sale de aquí,
       es una ruta de este sitio, y `signInAction` vuelve a comprobarla
       antes de usarla: un `?next` puede venir escrito a mano. */
    url.searchParams.set("next", pathname);

    return NextResponse.redirect(url);
  }

  if (signedIn && GUEST_ONLY.includes(pathname)) {
    return NextResponse.redirect(new URL("/profile", request.url));
  }

  return NextResponse.next();
}

/**
 * Las rutas de la API y los ficheros estáticos se dejan fuera: las
 * primeras llevan su propia comprobación —una sesión no vale para
 * llamarlas— y los segundos no son páginas. `/signin` sí entra, que es
 * justamente una de las dos redirecciones de arriba.
 */
export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};