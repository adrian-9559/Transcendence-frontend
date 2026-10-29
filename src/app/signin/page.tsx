import Link from "next/link";
import { SignInForm } from "@/components/signin-form";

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
  const { next } = await searchParams;

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-16 sm:px-8">
      <div className="wire glow-ring p-6 sm:p-8">
        <SignInForm next={safeNext(next)} />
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
