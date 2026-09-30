/* The knobs of the eye tracker that the settings page exposes. They are
   plain data rather than props on the component because both the store
   and the panel need the list of valid values, and a component that
   exported its own options as well would be importing from two places.

   These lists are also the save format: a value read back out of
   localStorage has to be one of these strings, so a new shape is added
   HERE first and drawn in eye-tracker.tsx second — and one taken off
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
