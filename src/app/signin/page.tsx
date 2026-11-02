import Link from "next/link";
import { SignInForm } from "@/components/auth/signin-form";

/**
 * La pantalla de entrada.
 *
 * Server Component, a propósito: es donde se lee el `?next` que el proxy
 * dejó al expulsar a alguien de una ruta privada, y eso se hace con
 * `searchParams`, que en el servidor es una promesa. Leyéndolo aquí, el
 * Client Component de dentro se queda con un `string` y sin
 * `useSearchParams`.
 *
 * La protección de esta ruta —que un usuario con sesión abierta no
 * debería ver— la pone el proxy, que ya sabe si hay cookie antes de
 * renderizar nada.
 */

/** Solo se admite una ruta interna; lo demás vuelve al perfil. */
function safeNext(value: string | string[] | undefined): string {
  const path = typeof value === "string" ? value.trim() : "";

  return path.startsWith("/") && !path.startsWith("//") ? path : "/profile";
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next, from } = await searchParams;
  const fromPlay = from === "play";

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`login-page mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col justify-center overflow-y-auto px-5 py-8 sm:px-8 sm:py-12 ${
        fromPlay ? "login-page-transition" : ""
      }`}
    >
      <SignInForm next={safeNext(next)} />

      <div className="mt-4 flex flex-col items-center gap-4 text-center">
        <Link
          href="/game"
          className="hud text-vector transition-colors hover:text-neon"
        >
          PLAY AS GUEST
        </Link>
      </div>
    </main>
  );
}
