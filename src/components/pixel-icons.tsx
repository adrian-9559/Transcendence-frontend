/* ── iconos píxel del dock ────────────────────────────────────
   Del set pixelarticons (MIT, Gerrit Halfmann — pixelarticons.com),
   en línea para no cargar fuente ni dependencia: rejilla de 24, una
   sola tinta (`currentColor`) como los lucide a los que sustituyen.
   `crispEdges` prohibe al navegador suavizar los dientes. */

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
      viewBox="0 0 24 24"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** El juego: un cohete de morro, ojo de buey recortado al fondo,
    aletas y llama. Dibujado aquí porque el set no trae cohete: rejilla
    de 24 y su mismo lenguaje para que no desentone. La llama arde en
    el naranja fijo del juego venga el acento que venga. */
export function RocketIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <rect x="11" y="1" width="2" height="1" />
      <rect x="10" y="2" width="4" height="1" />
      <rect x="9" y="3" width="6" height="2" />
      <rect x="9" y="5" width="6" height="6" />
      <rect x="9" y="11" width="6" height="1" />
      <rect x="5" y="11" width="4" height="4" />
      <rect x="15" y="11" width="4" height="4" />
      <rect x="10" y="12" width="4" height="2" />
      <rect x="10" y="6" width="4" height="3" fill="var(--color-void)" />
      <g fill="var(--color-fire)">
        <rect x="11" y="14" width="2" height="4" />
        <rect x="11" y="18" width="2" height="1" />
        <rect x="9" y="15" width="1" height="1" />
        <rect x="14" y="15" width="1" height="1" />
      </g>
    </Pixel>
  );
}

/** El ranking: una copa con sus asas. */
export function TrophyIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <path d="M16 17H13V19H15V21H9V19H11V17H8V15H16V17ZM18 5H22V11H20V7H18V11H20V13H18V15H16V5H8V15H6V13H4V11H6V7H4V11H2V5H6V3H18V5Z" />
    </Pixel>
  );
}

/** Los amigos: dos bustos, el de atrás asomando. */
export function FriendsIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <path d="M5 2h6v2H5zm10 0h4v2h-4zM5 10h6v2H5zm10 0h4v2h-4zm4-6h2v6h-2zm-8 0h2v6h-2zM3 4h2v6H3zM0 18h2v4H0zm14 0h2v4h-2zm8 0h2v4h-2zM4 14h8v2H4zm12 0h4v2h-4zM2 16h2v2H2zm10 0h2v2h-2zm8 0h2v2h-2z" />
    </Pixel>
  );
}

/** El invitado: un busto solo, la cara que aún no sigue al cursor. */
export function PersonIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <path d="M9 2h6v2H9zm0 8h6v2H9zm6-6h2v6h-2zM7 4h2v6H7zM4 18h2v4H4zm14 0h2v4h-2zM8 14h8v2H8zm-2 2h2v2H6zm10 0h2v2h-2z" />
    </Pixel>
  );
}

/** Los ajustes: tres deslizadores. Se lee a cualquier tamaño, que es
    justo lo que la llave dibujada a mano no hacía. */
export function SlidersIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <path d="M17 18h5v2h-5v2h-2v-6h2v2Zm-4 2H2v-2h11v2Zm-4-5H7v-2H2v-2h5V9h2v6Zm13-2H11v-2h11v2Zm-7-9h7v2h-7v2h-2V2h2v2Zm-4 2H2V4h9v2Z" />
    </Pixel>
  );
}
