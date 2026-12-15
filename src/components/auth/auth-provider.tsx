"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { invalidateHint, useSessionHint } from "@/lib/session-hint";
import { toSessionUser, type SessionUser } from "@/lib/session-keys";
import { stopChat } from "@/lib/chat";

/**
 * Quién está volando ahora mismo, para el navegador.
 *
 * Es la mitad del estado de sesión que el cliente puede tener; la otra
 * mitad —los tokens— vive solo en la cookie cifrada del servidor, y por
 * eso este provider nunca ve un token ni podría escribir uno.
 *
 * Dos fuentes, y la diferencia importa. La cookie `ll.session.hint`
 * responde al instante y sin red, así que el dock pinta bien en el
 * primer fotograma; `GET /api/auth/session` es la que dice la verdad,
 * porque abre la cookie de verdad y puede comprobar el token. En el
 * hueco entre las dos, `status` es `"loading"` y quien lo use sabe que
 * aún no hay respuesta: no se decide con la pista.
 *
 * Los cambios llegan como navegaciones, no como eventos. El login y el
 * logout se resuelven en el servidor y en el navegador solo se ve un
 * cambio de ruta; una cookie tampoco emite nada como las de
 * localStorage. Por eso se revalida en cada cambio de `pathname`, que
 * es justo cuando puede haber habido un login o un logout detrás.
 */

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type AuthUser = SessionUser;

type AuthContextValue = {
  /** El piloto confirmado por el servidor. `null` hasta que responda. */
  user: AuthUser | null;
  status: AuthStatus;
  /** Optimista: la pista de la cookie, o la confirmación si ya llegó. */
  isSignedIn: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Lo que vuelve de `/api/auth/session` solo es un usuario si lo dice el
 * mismo normalizador que usan la cookie y el cliente de la API.
 *
 * Comprobaba el `id` y el `email` a mano, lo que dejaba pasar cualquier
 * cosa que los trajera. Con los ajustes dentro del sobre eso ya no da
 * igual: un `theme` que no sea de las listas del proyecto llegaría hasta
 * el `data-theme` y dejaría la página sin acento, así que quien valida
 * tiene que ser el mismo que decide qué es un valor válido.
 */
function isUser(value: unknown): value is AuthUser {
  return toSessionUser(value) !== null;
}

/**
 * Le pregunta al servidor quién es el piloto. `null` si no hay sesión.
 *
 * Fuera del componente a propósito: es una llamada de red, no estado de
 * React, y así el efecto de abajo se limita a recoger lo que le llega
 * en vez de mezclar las dos cosas.
 */
async function askServer(): Promise<AuthUser | null> {
  try {
    const response = await fetch("/api/auth/session", { cache: "no-store" });

    if (!response.ok) return null;

    const payload: unknown = await response.json();
    const user =
      typeof payload === "object" && payload !== null
        ? (payload as { user?: unknown }).user
        : null;

    return isUser(user) ? user : null;
  } catch {
    // Sin red tampoco se puede afirmar que haya sesión, y afirmar que la
    // hay cuando no se sabe es lo que dejaría ver contenido protegido
    // en un cliente. Las páginas privadas están guardadas en
    // el servidor de todos modos, así que esto no decide nada.
    return null;
  }
}

/**
 * Las rutas que exigen sesión, espejo del `PRIVATE` del proxy.
 *
 * Se duplica la lista a propósito y no se importa: el proxy corre en el
 * servidor y esto en el navegador, y una constante compartida obligaría
 * a un módulo común entre los dos mundos por cuatro cadenas. Si se
 * añade una ruta privada, hay que añadirla en los dos sitios.
 */
const PRIVATE_PATHS = [
  "/profile",
  "/chat",
  "/friends",
  "/achievements",
  "/game",
];

function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PATHS.some((route) => pathname.startsWith(route));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const hint = useSessionHint();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  useEffect(() => {
    /* Dos navegaciones seguidas pueden devolver las respuestas en
       desorden, y quedarse con la más antigua dejaría el dock mintiendo
       hasta el siguiente clic. `live` se apaga al desmontar o al
       cambiar de ruta, y las respuestas tardías se descartan. */
    let live = true;

    void askServer().then((confirmed) => {
      if (!live) return;

      setUser(confirmed);
      setStatus(confirmed ? "authenticated" : "unauthenticated");
      /* La cookie puede haber cambiado —un login, un logout— y la
         instantánea cacheada se relee para que el siguiente render ya
         diga la verdad. */
      invalidateHint();
    });

    return () => {
      live = false;
    };
  }, [pathname]);

  /* Volver a la pestaña con la sesión ya cerrada: sin esto, la página
     abierta se quedaría pintando contenido privado hasta la siguiente
     navegación, porque el proxy solo actúa al pedir una ruta. Al
     hacerse visible el documento se vuelve a preguntar al servidor, y
     si ya no hay sesión el efecto de abajo manda al login. */
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState !== "visible") return;

      void askServer().then((confirmed) => {
        setUser(confirmed);
        setStatus(confirmed ? "authenticated" : "unauthenticated");
        invalidateHint();
      });
    };

    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);

    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, []);

  /* Sin sesión confirmada no hay página privada que mirar: al login,
     guardando dónde estaba para volver después. `/game` también es
     privada —sin sesión la partida no se puede guardar y el 401 no
     tiene arreglo desde el juego— y nunca desde el propio `/signin`,
     que es donde se aterriza. */
  useEffect(() => {
    if (status !== "unauthenticated") return;
    if (!isPrivatePath(pathname)) return;

    router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      /* La pista solo cuenta mientras no haya respuesta del servidor.
         En cuanto dice que no, una cookie vieja no puede volver a
         declararle a alguien que ha iniciado sesión. */
      isSignedIn: status === "loading" ? hint !== null : user !== null,
    }),
    [user, status, hint],
  );

  /* El socket del chat se para aquí y no en el botón de cerrar sesión,
     porque cerrar sesión no es lo único que la deshace: es también el
     enlace del dock, y es también que la cookie caduque sola. Este
     provider es el único sitio del navegador que sabe si hay sesión o
     no, así que es el único que puede reaccionar a las tres.

     Sin esto, un logout dejaría un WebSocket reconectando con un token
     que ya no vale —el gateway lo cierra con 4401 y `chat-socket`
     para, pero solo después de haber gastado la conexión—. Y una
     sesión caducada por el tiempo dejaría el chat reconectando en
     segundo plano hasta que se recargara la página. */
  useEffect(() => {
    if (status === "unauthenticated") stopChat();
  }, [status]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  }

  return context;
}