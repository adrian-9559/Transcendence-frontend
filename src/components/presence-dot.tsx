import type { Presence } from "@/lib/presence";

/**
 * El punto de estado de un piloto: verde si está por aquí, ámbar si entró
 * hace poco, gris si no se le ve.
 *
 * El color sale de `data-presence` y de la hoja de estilos; este
 * componente solo dice CUÁL es. Va con `aria-hidden` porque quien lo pinta
 * ya escribe el estado al lado —«ONLINE», «OFFLINE»—: el punto es solo el
 * color, y leerlo dos veces es leer la fila dos veces. Quien lo use tiene
 * que seguir poniendo el texto.
 *
 * Vive en su propio archivo porque lo necesitan tres pantallas: la lista
 * de amigos, la lista de conversaciones del chat y el widget. Con una
 * copia en cada una, el mismo piloto acabaría con tres puntos de distinto
 * sitio.
 */
export function PresenceDot({ presence }: { presence: Presence }) {
  return (
    <span
      className="absolute right-[-1px] bottom-[-1px] size-[22%] min-h-[6px] min-w-[6px] max-h-[9px] max-w-[9px] rounded-full border border-void bg-vector-off data-[presence=recently]:bg-pickup data-[presence=online]:bg-friend data-[presence=online]:shadow-[0_0_6px_var(--color-friend)]"
      data-presence={presence}
      aria-hidden
    />
  );
}
