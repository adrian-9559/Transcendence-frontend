/* ── iconos píxel del dock ────────────────────────────────────
   Bloques sobre una rejilla de 16, sin diagonales ni curvas: a 20px
   cada bloque son poco más de un píxel de pantalla, así que el diente
   se lee. `crispEdges` prohibe al navegador suavizarlos. Una sola
   tinta (`currentColor`) como los lucide a los que sustituyen, salvo
   la llama del cohete, que arde en el naranja fijo del juego venga el
   acento que venga. */

function Pixel({
  size = 20,
  children,
}: {
  size?: number;
  children: React.ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** El juego: un cohete de morro, aletas y llama. */
export function RocketIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <rect x="7" y="1" width="2" height="1" />
      <rect x="6" y="2" width="4" height="1" />
      <rect x="6" y="3" width="4" height="4" />
      <rect x="4" y="6" width="2" height="3" />
      <rect x="10" y="6" width="2" height="3" />
      <rect x="6" y="7" width="4" height="2" />
      <g fill="var(--color-fire)">
        <rect x="7" y="9" width="2" height="3" />
        <rect x="7" y="12" width="2" height="1" />
        <rect x="5" y="10" width="1" height="1" />
        <rect x="10" y="10" width="1" height="1" />
      </g>
    </Pixel>
  );
}

/** El ranking: una medalla con sus cintas. Las cintas dejan una V de
    aire entre ellas —sin ella todo fundía en un bolo— y el centro se
    recorta al fondo para que se lea el aro. */
export function MedalIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <rect x="5" y="1" width="2" height="4" />
      <rect x="9" y="1" width="2" height="4" />
      <rect x="6" y="4" width="4" height="1" />
      <rect x="6" y="6" width="4" height="1" />
      <rect x="5" y="7" width="6" height="5" />
      <rect x="4" y="8" width="8" height="3" />
      <rect x="6" y="12" width="4" height="1" />
      <rect x="7" y="8" width="2" height="2" fill="var(--color-void)" />
    </Pixel>
  );
}

/** Los amigos: dos bustos, el de atrás asomando por la derecha. Donde
    se tocan se funden —siguen siendo dos, se ve en las cabezas—. */
export function FriendsIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <rect x="10" y="2" width="3" height="3" />
      <rect x="8" y="5" width="6" height="3" />
      <rect x="3" y="6" width="4" height="4" />
      <rect x="1" y="10" width="8" height="3" />
    </Pixel>
  );
}

/** El invitado: un busto solo, la cara que aún no sigue al cursor. */
export function PersonIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <rect x="6" y="2" width="4" height="4" />
      <rect x="4" y="6" width="8" height="4" />
      <rect x="5" y="10" width="6" height="2" />
      <rect x="6" y="12" width="4" height="1" />
    </Pixel>
  );
}

/** Los ajustes: una llave vertical de boca abierta. La muesca es de
    dos por dos —con un píxel no se veía y la llave parecía una
    admiración—. */
export function WrenchIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <rect x="5" y="1" width="2" height="3" />
      <rect x="9" y="1" width="2" height="3" />
      <rect x="5" y="3" width="6" height="2" />
      <rect x="7" y="5" width="2" height="9" />
      <rect x="6" y="14" width="4" height="1" />
    </Pixel>
  );
}
