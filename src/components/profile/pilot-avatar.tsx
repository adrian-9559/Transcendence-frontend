"use client";

import { Watcher } from "@/components/shared/eye-tracker";
import { useSettings } from "@/components/settings/settings-provider";

/**
 * El avatar del piloto: el mismo ojo que se elige en /settings, con la
 * forma y el aspecto que ese jugador haya guardado.
 *
 * No es una imagen ni un fichero. Es el ajuste que eligió el piloto —del
 * backend si tiene cuenta, de la cookie del navegador si no— así que el
 * componente tiene que ser cliente para leerlo: el servidor no puede
 * llegar a ninguno de los dos, y pinta los valores por defecto. La
 * página que lo aloja puede seguir siendo de servidor; aquí no hay
 * ninguna prop, todo lo que necesita sale del ajuste.
 *
 * Sustituye al círculo con el logo que llevaba la ficha: una marca fija,
 * la misma para todos los pilotos, que por lo tanto no distinguía a
 * nadie. Esta sale del ajuste, así que es de quien la mira.
 */
export function PilotAvatar({ size = 80 }: { size?: number }) {
  const { eyeShape, eyeLook, avatarColor } = useSettings();

  /* `body` y no el marco del propio avatar: medido contra sus 80px la
     mirada llegaría al borde en cuanto el cursor rozara la ficha, y en
     una marca tan pequeña eso es un parpadeo. Contra la página entera la
     cara se vuelve despacio, igual que en /settings. */
  return (
    <div data-theme={avatarColor} className="shrink-0">
      <Watcher size={size} frameSize={92} shape={eyeShape} eyes={eyeLook} within="body" />
    </div>
  );
}
