"use client";

import { FLIGHT_LABELS, type RivalInfo } from "@/lib/race";

/* ══ Chip del rival ═══════════════════════════════════════════
   El marcador de la carrera en el HUD: aterrizajes del rival y su
   estado (VOLANDO/ATERRIZADO/EXPLOTADO), junto a los instrumentos.

   Espejo de lo que `RivalIndicator` dibuja dentro de Unity: aquí
   está la cifra que se lee de un vistazo, allí la flecha. Va por
   debajo del menú de pausa y de los overlays (z-10), así que al
   abrirlos se tapa y no compite.

   Posición: abajo a la izquierda en escritorio, donde los relojes
   están centrados; arriba en móvil, que es donde `game-immersive.css`
   sube el panel de instrumentos (misma media query de 820 px / 500 px
   de alto). */

export function RaceChip({ rival }: { rival: RivalInfo }) {
  return (
    <div
      role="status"
      aria-label={`Rival: ${rival.landings} aterrizajes, ${FLIGHT_LABELS[rival.state]}`}
      className="hud pointer-events-none absolute bottom-2 left-2 z-[2] border border-neon/50 bg-void/80 px-2 py-1 text-[0.6rem] tracking-widest text-neon shadow-[0_0_12px_var(--glow-soft)] max-[820px]:bottom-auto max-[820px]:top-2 [@media(max-height:500px)]:bottom-auto [@media(max-height:500px)]:top-2"
    >
      RIVAL: {rival.landings} · {FLIGHT_LABELS[rival.state]}
    </div>
  );
}
