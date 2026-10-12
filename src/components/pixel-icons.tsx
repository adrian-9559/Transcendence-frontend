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

/** El juego: un cohete de trazo grueso. Dibujado aquí porque el set
    no trae cohete, pero con su regla de oro: nada por debajo de dos
    píxeles —a 20px de muestra, el detalle de uno funde en mancha y
    por eso la versión anterior se leía como un icono mal hecho—.
    Todo a una tinta: el naranja llega con la cercanía, como los
    demás toques. */
export function RocketIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      {/* Arte del dueño: rejilla de 10 sobre el marco de 24, así que se
          mete en su propio <svg> escalado al doble y centrado —a la
          misma escala que el resto se veía diminuto—. Trae sus colores
          fijos, así que este no apaga al reposo: es el cohete tal cual. */}
      <svg x="3" y="1" width="18" height="22" viewBox="1 0 9 11">
        <rect x="4" y="8" width="2" height="1" fill="#FF4500" />
        <rect x="4" y="9" width="2" height="1" fill="#FFD700" />
        <rect x="2" y="6" width="1" height="2" fill="#DC143C" />
        <rect x="7" y="6" width="1" height="2" fill="#DC143C" />
        <rect x="4" y="2" width="2" height="6" fill="#F0F8FF" />
        <rect x="3" y="4" width="4" height="3" fill="#F0F8FF" />
        <rect x="4" y="1" width="2" height="1" fill="#DC143C" />
        <rect x="4" y="4" width="2" height="1" fill="#00BFFF" />
      </svg>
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
