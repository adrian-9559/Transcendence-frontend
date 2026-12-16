import Link from "next/link";

/**
 * El título de las páginas que cuelgan del perfil (`/matches`,
 * `/achievements`) con «← PROFILE» a su derecha: se llega a ellas con
 * VIEW ALL desde el perfil, y esto es la vuelta directa. El dock
 * también las marca como YOU (`magnifying-dock.tsx`).
 *
 * En el móvil (< 640 px) el botón no sale: ahí la barra de arriba ya
 * tiene el del avatar, que lleva al perfil, y un título largo como
 * ACHIEVEMENTS no deja sitio para los dos.
 *
 * El título queda a la misma altura que el de PROFILE: el botón va en
 * su fila y sus márgenes negativos hacen que su zona de toque (44 px)
 * no alargue la fila.
 */
export function ProfileSubpageTitle({ children }: { children: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="hud text-vector !text-[1.5rem] sm:!text-[1.85rem]">{children}</h1>
      <Link
        href="/profile"
        className="hud-chip -my-3 hidden min-h-11 sm:inline-flex shrink-0 items-center gap-2 border border-vector-line px-3 text-vector-mid transition-colors hover:border-neon/60 hover:text-neon focus-visible:text-neon"
      >
        <span aria-hidden="true">←</span> PROFILE
      </Link>
    </div>
  );
}
