import { isEyeLook, isEyeShape } from "@/data/eye";
import { defaultTheme, themes } from "@/data/themes";

/**
 * Los ajustes del cliente, de quién son y dónde viven.
 *
 * La fuente de la verdad es el backend: la fila `profiles` de la cuenta,
 * con `theme`, `avatar_shape` y `avatar_eyes`. Es lo que sobrevive al
 * navegador y lo que sigue a la persona a otro equipo.
 *
 * `localStorage` es lo que permite que el tema se pinte en el color
 * correcto en el primer fotograma. El color se aplica con un `data-theme`
 * en el `<html>` que pone un script que corre ANTES de hidratar, y un
 * script de ese tipo no puede preguntar nada a nadie —no hay token, ni
 * fetch, ni servidor—, así que solo puede leer algo que ya esté en el
 * documento. Por eso existe este valor.
 *
 * Y aquí está lo que hace que cada usuario tenga la suya: lo guardado
 * lleva dentro el `id` de quien lo eligió, y eso se comprueba en cuanto
 * la sesión responde. Si lo que hay en el navegador no es de la persona
 * que ha entrado, no es de nadie y se descarta entero. Sin eso, cerrar
 * sesión y entrar con otra cuenta en el mismo navegador dejaría el tema
 * y el avatar de la primera en la ficha de la segunda.
 *
 * El `id` va dentro del valor y no en el nombre de la clave porque el
 * script del primer pintado lee un solo valor y de ahí saca el color. Si
 * el dueño no coincidiera, el script no puede hacer nada —aún no sabe de
 * quién es— y pinta lo que hay; el store lo corrige en cuanto la sesión
 * responde. Solo se ve ese parpadeo si se acaba de cambiar de cuenta.
 */

export const SETTINGS_KEY = "ll.settings";

export const REDUCED_MOTION = "reduced";
export const FULL_MOTION = "full";

/**
 * Lo que hay en `localStorage`: los ajustes y quién los eligió. El `owner`
 * es lo que hace que la cuenta de una persona no salga en la ficha de otra,
 * y lo comprueba el store en cuanto la sesión responde.
 */
export interface StoredSettings {
  owner: string;
  theme: string;
  avatarColor?: string;
  motion: string;
  shape: string;
  eyes: string;
}

/**
 * Lee lo guardado y se queda solo con lo que sea válido.
 *
 * Descarta el resto en silencio, y por dos razones. Una es la rutina:
 * un valor editado a mano, o de una versión anterior del formato, no
 * puede romper la página —cae a los valores por defecto, que es lo que
 * se pintaba antes de que existiera esto—. La otra es la que importa:
 * un `data-theme` con un color que no existe deja la página sin acento,
 * y un avatar con una forma que el componente no dibuja no sale nada.
 */
export function decodeSettings(value: string | null | undefined): StoredSettings | null {
  if (!value) return null;

  let settings: unknown;
  try {
    settings = JSON.parse(value);
  } catch {
    return null;
  }

  if (typeof settings !== "object" || settings === null) return null;

  const raw = settings as Record<string, unknown>;
  const owner = typeof raw.owner === "string" && raw.owner.length > 0 ? raw.owner : null;

  /* Sin dueño no se admiten ajustes: un valor sin saber de quién es es
     justo el caso que esta comprobación viene a impedir, y el peor
     resultado posible sería adjudicarle a alguien los ajustes de otro. */
  if (!owner) return null;

  return {
    owner,
    theme: themes.some((theme) => theme.id === raw.theme) ? (raw.theme as string) : defaultTheme,
    avatarColor: themes.some((theme) => theme.id === raw.avatarColor)
      ? (raw.avatarColor as string)
      : "mono",
    motion: raw.motion === REDUCED_MOTION ? REDUCED_MOTION : FULL_MOTION,
    shape: isEyeShape(raw.shape) ? raw.shape : "Cube",
    eyes: isEyeLook(raw.eyes) ? raw.eyes : "Slant",
  };
}

export function encodeSettings(settings: StoredSettings): string {
  return JSON.stringify(settings);
}

/**
 * Se inyecta en el layout raíz y corre antes del primer pintado, de modo
 * que la página aparece ya tintada con el tema guardado en vez de parpadear
 * en cyan. No mira de quién son los ajustes: no puede, todavía no lo sabe.
 * El store los revisa en cuanto la sesión responde y descarta los que no
 * sean de esta persona.
 *
 * Es el único punto que lee estos ajustes durante la carga inicial; el
 * provider solo los usa a partir de la hidratación.
 */
export const settingsScript = [
  "(function(){try{",
  "var r=document.documentElement;",
  "if(r.getAttribute('data-theme'))return;",
  `var s=JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_KEY)})||'null');`,
  "if(!s)return;",
  `if(${JSON.stringify(themes.map((theme) => theme.id))}.indexOf(s.theme)>-1){r.setAttribute("data-theme",s.theme)}`,
  `if(s.motion===${JSON.stringify(REDUCED_MOTION)}){r.setAttribute("data-motion",${REDUCED_MOTION})}`,
  "}catch(_){}})()",
].join("");
