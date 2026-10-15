export type ThemeId =
  | "mono"
  | "magenta"
  | "cyan"
  | "lime"
  | "amber"
  | "crimson"
  | "violet"
  | "acid";

export type Theme = {
  id: ThemeId;
  label: string;
  /** Accent principal. */
  neon: string;
  /** Tinte claro del acento. */
  soft: string;
  /** Tinte profundo del acento. */
  deep: string;
  /** Color de líneas de la retícula. */
  line: string;
};

export const themes: Theme[] = [
  /* MONO es la identidad: blanco sobre negro, como el arcade original.
     El `id` sigue siendo "cyan" porque el backend valida con sus enums
     escritos a mano y un id nuevo devolvería 400 al guardar — la
     etiqueta es de aquí y el id es de los dos. Los otros seis colores
     no tiñen la página: son el toque (selecciones, focos, activos)
     sobre la base blanca y negra. */
  {
    id: "mono",
    label: "MONO",
    neon: "#f2feff",
    soft: "#ffffff",
    deep: "#1d2123",
    line: "#23282b",
  },
  {
    id: "magenta",
    label: "MAGENTA",
    neon: "#ff2bd6",
    soft: "#ffa8f0",
    deep: "#4a0739",
    line: "#3c0a30",
  },
  /* Cian en tercera posición. OJO: el `id` sigue siendo "sky" porque
     el backend valida con sus enums escritos a mano — cambiarlo a
     "cyan" chocaría con el MONO y devolvería 400 al guardar. La
     etiqueta y el color sí son cian. */
  {
    id: "cyan",
    label: "CYAN",
    neon: "#22e5ff",
    soft: "#8df4ff",
    deep: "#06414f",
    line: "#0e333c",
  },
  {
    id: "lime",
    label: "LIME",
    neon: "#4dff4d",
    soft: "#bdffbd",
    deep: "#0d3a0d",
    line: "#0c2c0c",
  },
  {
    id: "amber",
    label: "AMBER",
    neon: "#ffa62b",
    soft: "#ffd9a8",
    deep: "#452600",
    line: "#331c05",
  },
  {
    id: "crimson",
    label: "CRIMSON",
    neon: "#ff2d3d",
    soft: "#ffa0a8",
    deep: "#45060d",
    line: "#33060b",
  },
  {
    id: "violet",
    label: "VIOLET",
    neon: "#9d4dff",
    soft: "#d9bcff",
    deep: "#2a0a4f",
    line: "#21093b",
  },
  {
    id: "acid",
    label: "ACID",
    neon: "#eaff2e",
    soft: "#f8ff9c",
    deep: "#3d3a05",
    line: "#2d2b05",
  },
];

export const defaultTheme: ThemeId = "mono";

export function isThemeId(value: unknown): value is ThemeId {
  return themes.some((theme) => theme.id === value);
}
