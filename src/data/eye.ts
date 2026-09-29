/* The knobs of the eye tracker that the settings page exposes. They are
   plain data rather than props on the component because both the store
   and the panel need the list of valid values, and a component that
   exported its own options as well would be importing from two places. */

export const EYE_SHAPES = [
  "Ball",
  "Circle",
  "Cube",
  "Pill",
  "Hexagon",
  "Hex flat",
] as const;

export type EyeShape = (typeof EYE_SHAPES)[number];

export const EYE_LOOKS = ["Slant", "Dots", "Squares"] as const;

export type EyeLook = (typeof EYE_LOOKS)[number];

export function isEyeShape(value: unknown): value is EyeShape {
  return EYE_SHAPES.some((shape) => shape === value);
}

export function isEyeLook(value: unknown): value is EyeLook {
  return EYE_LOOKS.some((look) => look === value);
}
