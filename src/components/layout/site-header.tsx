"use client";

import { usePathname } from "next/navigation";
import { MagnifyingDock } from "@/components/layout/magnifying-dock";

/* En el menú principal no hay barra: ni logo ni dock. El menú ya
   trae sus propios caminos (PLAY, RANKING, CREATE ONE) y la
   barra solo duplicaba el título que el héroe pone en grande. */
export function SiteHeader() {
  const pathname = usePathname();

  if (pathname === "/" || pathname === "/signin") return null;

  return (
    <header className="sticky top-0 z-30 py-2 sm:py-4">
      <div className="mx-auto flex w-full max-w-6xl justify-center px-3 sm:px-8">
        <MagnifyingDock />
      </div>
    </header>
  );
}
