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

/** El juego: un mando del set. Se probó el cohete dibujado a mano
    (tu arte queda guardado en el historial) pero no se leía, así que
    vuelta al mando: a una tinta para que encienda en naranja con la
    cercanía, como los demás toques. */
export function GamepadIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <path d="M4 4h16v2H4zm0 14h16v2H4zM2 6h2v12H2zm18 0h2v12h-2zM8 9h2v6H8z" />
      <path d="M6 11h6v2H6zm8-2h2v2h-2zm2 4h2v2h-2z" />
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

/** El chat: un bocadillo con la cola abajo a la derecha. Se dibuja a
    mano y no sale del set porque el del set trae la cola al revés y
    aquí lo que importa es que se lea junto a los dos bustos de los
    amigos, que es justo lo que distingue una marca de la otra. */
export function ChatIcon({ size = 20 }: { size?: number }) {
  return (
    <Pixel size={size}>
      <path d="M4 2h16v2H4zM2 4h2v12H2zM20 4h2v12h-2zM4 14h16v2H4zM4 16h4v2H4zM6 18h2v2H6zM8 20h2v2H8z" />
      <path d="M6 6h10v2H6zM6 10h6v2H6z" />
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
