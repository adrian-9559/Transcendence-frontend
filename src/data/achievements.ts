/**
 * El catálogo de logros — **copia de respaldo y semilla**, ya no la
 * fuente que manda.
 *
 * La lista buena vive en la tabla `achievements` del backend: es quien
 * la lee para desbloquear, y tener el catálogo escrito en dos sitios
 * era justo el riesgo de que los umbrales de una mitad y de la otra
 * dejaran de cuadrar. `GET /api/achievements` manda el catálogo entero
 * con el progreso encima, y lo que llega de ahí es lo que se pinta.
 *
 * Este archivo se queda por dos motivos y ninguno es «por si acaso»:
 *
 *  - **Respaldo.** Mientras la ruta del backend no exista (404) o no
 *    responda, la web puede enseñar los nueve logros con su texto y el
 *    progreso a cero, en vez de una pantalla vacía. Es lo que hace la
 *    sección del perfil.
 *  - **Semilla.** Es la fuente de la que se copia a la tabla: el
 *    `INSERT` de `docs/LOGROS.md` está escrito a partir de aquí. Si se
 *    cambia un umbral, se cambia en los dos sitios —el papel lo dice—.
 *
 * Los textos y umbrales de la tabla mandan siempre que lleguen: si el
 * backend enseña un logro con un título distinto al de aquí, gana el
 * del backend. Aquí solo se pinta lo que no llega de allí.
 */

export type Achievement = {
  /** Estable y en el mismo formato que espera el backend. */
  code: string;
  title: string;
  description: string;
  /** Umbrales de los niveles I, II y III, de menor a mayor. */
  tiers: number[];
  /** Cómo se enseña el valor: KM, PTS, U/S… */
  unit: string;
  /**
   * Dónde se mide. `global` acumula sobre todas las partidas;
   * `match` solo mira la mejor partida individual.
   */
  scope: "global" | "match";
  /** El modo de esa mejor partida, cuando el logro es de un modo. */
  mode?: "landing" | "race";
  /**
   * La métrica de la que nace el valor, con el nombre con el que viaja
   * en `POST /api/matches` (docs/LOGROS.md). La UI no la usa: está aquí
   * para que la semilla de la tabla y el cuerpo de esa ruta no se
   * desincronicen sin que nadie lo vea.
   */
  metric: string;
};

export const achievements: Achievement[] = [
  {
    code: "ACH-001",
    title: "First Contact",
    description: "Complete a first touchdown without breaking the lander.",
    unlocked: true,
  },
  {
    code: "ACH-002",
    title: "Soft Falling",
    description: "Land with a vertical speed under 10.",
    unlocked: true,
  },
  {
    code: "ACH-003",
    title: "Full Tank",
    description: "Touch down using less than a quarter of the fuel.",
    unlocked: false,
  },
  {
    code: "ACH-004",
    title: "Hard Landing",
    description: "Land with a vertical speed over 200.",
    unlocked: false,
  },
  {
    code: "ACH-005",
    title: "No Brakes",
    description: "Complete a descent without firing the engine once.",
    unlocked: false,
  },
  {
    code: "ACH-006",
    title: "Time Attack Cleared",
    description: "Finish a time attack run with fuel to spare.",
    unlocked: false,
  },
  {
    code: "ACH-007",
    title: "Ridge Runner",
    description: "Cross five peaks in a single descent.",
    unlocked: false,
  },
  {
    code: "ACH-008",
    title: "Century",
    description: "Score 1000 points in endless mode.",
    unlocked: false,
  },
];

/** Niveles desbloqueados de un logro para un valor dado. */
export function tiersUnlocked(achievement: Achievement, value: number): number {
  return achievement.tiers.filter((threshold) => value >= threshold).length;
}

/** El valor con el que se pinta un umbral, sin decimales ni notación. */
export function formatAchievementValue(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}
