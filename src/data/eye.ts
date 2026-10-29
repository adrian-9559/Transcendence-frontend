/* The knobs of the eye tracker that the settings page exposes. They are
   plain data rather than props on the component because both the store
   and the panel need the list of valid values, and a component that
   exported its own options as well would be importing from two places.

   These lists are also the save format, on both sides: a value read
   back has to be one of these strings, so a new shape is added HERE
   first, drawn in eye-tracker.tsx second, and mirrored in the backend's
   `settings.model.ts` third — its enums are written by hand, so they go
   stale on their own and the PATCH would come back 400. One taken off
   this list is simply not read back, which is how a shape leaves the
   panel. The order is the order the panel lays them out in: the first
   five are the plain geometry the tracker shipped with, and after them
   come the ones that only exist because the panel can show you what
   you are picking. */

export const EYE_SHAPES = [
  "Circle",
  "Cube",
  "Pill",
  "Hexagon",
  "Hex flat",
  "Star",
  "Heart",
  "Flower",
  "Sun",
  "Diamond",
  "Egg",
  "Ghost",
] as const;

export type EyeShape = (typeof EYE_SHAPES)[number];

export const EYE_LOOKS = [
  "Slant",
  "Dots",
  "Squares",
  "Almonds",
  "Rings",
  "Hearts",
  "Sparkles",
  "Stars",
  "Diamonds",
] as const;

export type EyeLook = (typeof EYE_LOOKS)[number];

export function isEyeShape(value: unknown): value is EyeShape {
  return EYE_SHAPES.some((shape) => shape === value);
}

export function isEyeLook(value: unknown): value is EyeLook {
  return EYE_LOOKS.some((look) => look === value);
}

/* ══ el avatar, tal y como lo guarda el backend ══════════════
   Las dos mitades van juntas en una sola fila (`avatar_shape` y
   `avatar_eyes`), así que aquí también son un objeto o no son nada:
   medio avatar no es un avatar, y aceptarlo sería pintar un ojo con
   la forma de otro. */

/** El par que el backend guarda en la fila `profiles`. */
export interface PilotAvatar {
  shape: EyeShape;
  eyes: EyeLook;
  color?: ThemeId;
}

/**
 * Lee un avatar de donde venga —la respuesta de la API o una cookie— y
 * devuelve `null` ante cualquier otra cosa.
 *
 * Existe porque los enums están escritos dos veces, aquí y en los
 * `settings.model.ts` del backend, y esa duplicación se rompe sola en
 * cuanto uno de los dos lados añade un valor. El que recibe datos
 * ajenos es el que tiene que comprobar que lo que le llega es de su
 * lista: un valor desconocido no es un avatar, es un error, y se
 * descarta.
 */
export function readPilotAvatar(value: unknown): PilotAvatar | null {
  if (typeof value !== "object" || value === null) return null;

  const { shape, eyes, color } = value as {
    shape?: unknown;
    eyes?: unknown;
    color?: unknown;
  };

  if (!isEyeShape(shape) || !isEyeLook(eyes)) return null;
  return isThemeId(color) ? { shape, eyes, color } : { shape, eyes, color: "mono" };
}
import { isThemeId, type ThemeId } from "@/data/themes";
