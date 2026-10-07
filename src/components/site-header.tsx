"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MagnifyingDock } from "@/components/magnifying-dock";
import { useAuth } from "@/components/auth-provider";

/* En el home sin sesión no hay dock: solo el logo arriba a la
   izquierda. El dock aparece al iniciar sesión (y en el resto de
   páginas, como siempre). */
export function SiteHeader() {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const bare = pathname === "/" && !isSignedIn;

  return (
    <header className="sticky top-0 z-30 py-4">
      <div
        className={`mx-auto flex w-full max-w-6xl px-5 sm:px-8 ${
          bare ? "justify-start" : "justify-center"
        }`}
      >
        {bare ? (
          <Link
            href="/"
            aria-label="Lunar Lander — home"
            className="text-lg font-bold uppercase leading-none tracking-[0.06em] text-vector"
          >
            Lunar <span className="glow-text text-neon">Lander</span>
          </Link>
        ) : (
          <MagnifyingDock />
        )}
      </div>
    </header>
  );
}
