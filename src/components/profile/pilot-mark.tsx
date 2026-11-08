import { Watcher } from "@/components/shared/eye-tracker";
import { readPilotAvatar, type PilotAvatar } from "@/data/eye";
import { isThemeId, type ThemeId } from "@/data/themes";

/**
 * El avatar de un piloto cualquiera —no el tuyo.
 *
 * `PilotAvatar` no sirve aquí: lee `eyeShape` y `eyeLook` de los ajustes
 * de quien está mirando la pantalla, así que en el chat dibujaría seis
 * veces el mismo ojo. Este componente recibe la forma, los ojos y el color
 * como props y no sabe de dónde vienen, que es justo lo que necesita para
 * pintar a otra gente: el avatar de cada piloto sale de SU fila, no de lo
 * que el que está delante ha elegido para sí.
 *
 * Por eso es un componente de servidor que devuelve uno de cliente: el
 * `Watcher` ya lo es por dentro (mide formas contra el DOM), y el que
 * necesita estado es él, no este marco. Así el listado puede pintarse en
 * el servidor y el ojo sólo se despierta en el navegador.
 *
 * Los props se normalizan aquí y no en quien llama. Es la misma decisión
 * que en `readPilotAvatar`: el avatar viene de fuera —de la API, de un
 * hilo, de un sitio que no es este— y el sitio que recibe datos ajenos es
 * el que tiene que comprobar que son de su lista. Un `shape` que el
 * proyecto no conoce no es un avatar raro: es un avatar que no existe, y
 * lo que se pinta es el de por defecto.
 */

type Props = {
  /** El par `{ shape, eyes }`, o lo que llegue de donde venga. */
  avatar?: unknown;
  avatarUrl?: string | null;
  /**
   * El acento con el que se dibuja. Sin él, el de la página —que es lo
   * que quiere un avatar propio—. El color lo pone el padre, no esta
   * pieza: aquí solo se normaliza que sea uno de los siete.
   */
  hue?: ThemeId | null;
  size?: number;
  /**
   * Los ojos miran al cursor mientras esté dentro de `within`.
   *
   * Apagado por defecto porque una fila de seis caras girando a la vez se
   * le como el resto de la lista: en un crowd el movimiento tiene que ser
   * la excepción, o no es nada. Se enciende solo donde de verdad hay una
   * persona —la cabecera del hilo abierto— y en la lista se deja el
   * avatar quieto, que además es lo que lo hace legible.
   */
  live?: boolean;
  className?: string;
};

export function PilotMark({
  avatar,
  avatarUrl = null,
  hue = null,
  size = 40,
  live = false,
  className = "",
}: Props) {
  const mark: PilotAvatar | null = readPilotAvatar(avatar) ?? { shape: "Cube", eyes: "Slant" };
  const accent = isThemeId(hue) ? hue : null;

  return (
    <div
      className={`grid shrink-0 place-items-center leading-none ${className}`}
      /* `data-theme` en vez de un color en línea: la paleta ya está
         escrita en `globals.css` para estos mismos siete acentos, y
         duplicarla aquí en hexadecimal sería el sitio donde se quedan
         desincronizados. Al tener este subárbol su propio `data-theme`,
         el avatar toma su color del mismo sitio que un selector de
         tema, y no hay una segunda lista de colores que mantener. */
      data-theme={accent ?? undefined}
      style={{ "--pilot": `${size}px` } as React.CSSProperties}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt=""
          width={size}
          height={size}
          className="rounded-full object-cover"
        />
      ) : (
        <Watcher
          size={size}
          frameSize={size}
          shape={mark.shape}
          eyes={mark.eyes}
          idle={!live}
          follow={live ? 70 : 0}
          /* Sin `within`, el `Watcher` mide el alcance contra su propio
             marco, que aquí es una casilla de la lista: con la casilla
             debajo, la mirada llegaría al borde en cuanto el cursor la
             rozara. Midiendo contra la fila entera la cara se vuelve
             despacio mientras el puntero va cruzando la lista. */
          within={live ? ".chat-thread" : undefined}
        />
      )}
    </div>
  );
}
