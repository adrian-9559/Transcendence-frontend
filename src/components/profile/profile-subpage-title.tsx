"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import type { DictKey } from "@/lib/i18n";

/**
 * El título de las páginas que cuelgan del perfil (`/matches`,
 * `/achievements`) con una flecha a su izquierda que vuelve al perfil:
 * se llega a ellas con VIEW ALL, y esta es la vuelta directa. El dock
 * también las marca como YOU (`magnifying-dock.tsx`).
 *
 * En el móvil (< 640 px) la flecha no sale: ahí la barra de arriba ya
 * tiene el botón del avatar, que lleva al perfil, y un título largo
 * como ACHIEVEMENTS no deja sitio.
 *
 * El título queda a la misma altura que el de PROFILE: la flecha va en
 * su fila y sus márgenes negativos hacen que su zona de toque (44 px)
 * no alargue la fila.
 */
export function ProfileSubpageTitle({
  titleKey,
  children,
}: {
  titleKey?: DictKey;
  children?: string;
}) {
  const { t } = useLanguage();
  return (
    <div className="mb-4 flex items-center gap-4">
      <Link
        href="/profile"
        aria-label={t("profile.backToProfile")}
        title={t("profile.backToProfile")}
        className="-my-3 hidden h-11 w-11 shrink-0 items-center justify-center border border-vector-line text-vector-mid transition-colors hover:border-neon/60 hover:text-neon focus-visible:border-neon focus-visible:text-neon sm:inline-flex"
      >
        <ArrowLeft size={18} aria-hidden="true" />
      </Link>
      <h1 className="hud text-vector !text-[1.5rem] sm:!text-[1.85rem]">
        {titleKey ? t(titleKey) : children}
      </h1>
    </div>
  );
}
