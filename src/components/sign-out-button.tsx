"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { signOut, useSession } from "@/lib/session";

/* ══ cerrar sesión ═══════════════════════════════════════════
   Vive en su propio archivo y no dentro de la ficha porque esa
   página es un Server Component —tiene su `metadata`— y la sesión
   está en localStorage, que el servidor no ve. Es una isla
   cliente mínima: el resto de la ficha sigue llegando como HTML.

   El botón solo se pinta con la sesión abierta, y por el mismo
   motivo que el dock: /profile se puede escribir a mano en la barra
   de direcciones sin haber entrado nunca, y un SIGN OUT sobre una
   ficha de invitado no cierra nada — promete algo que no hay. El
   servidor entrega la página sin botón y el cliente lo añade al
   hidratar; que es exactamente el desajuste que la sesión ya
   asume y documenta en lib/session.ts.

   El salto va detrás del `signOut()`, no en vez de él: lo que apaga
   el ojo del dock es la bandera de localStorage, y el enrutador no
   la toca. Al revés, la navegación se dispara primero y la pantalla
   de inicio llega todavía con el icono de persona. */
export function SignOutButton() {
  const router = useRouter();
  const pilot = useSession();

  if (!pilot) return null;

  return (
    <button
      type="button"
      onClick={() => {
        signOut();
        router.push("/signin");
      }}
      className="hud inline-flex cursor-pointer items-center gap-2 border border-vector-line px-3 py-1.5 text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
    >
      <LogOut size={13} strokeWidth={2} aria-hidden="true" />
      SIGN OUT
    </button>
  );
}