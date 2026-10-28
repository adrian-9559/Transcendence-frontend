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
    title: "The Fast and the Furious",
    description: "Alcanza una velocidad de 1000 / 1500 / 2000.",
    tiers: [1000, 1500, 2000],
    unit: "U/S",
    scope: "global",
    metric: "maxSpeed",
  },
  {
    code: "ACH-002",
    title: "Controlador aéreo",
    description:
      "Mantén una velocidad media de 250 / 500 / 750 durante una partida en el modo aterrizaje.",
    tiers: [250, 500, 750],
    unit: "U/S",
    scope: "match",
    mode: "landing",
    metric: "avgSpeed",
  },
  {
    code: "ACH-003",
    title: "Salvador de los dinosaurios",
    description:
      "Destruye 10 / 35 / 80 asteroides durante una sola partida en el modo carrera.",
    tiers: [10, 35, 80],
    unit: "AST",
    scope: "match",
    mode: "race",
    metric: "asteroidsDestroyed",
  },
  {
    code: "ACH-004",
    title: "Autoestopista galáctico",
    description: "Recorre 10.000 / 50.000 / 100.000 km.",
    tiers: [10000, 50000, 100000],
    unit: "KM",
    scope: "global",
    metric: "distance",
  },
  {
    code: "ACH-005",
    title: "Taladro que perfora los cielos",
    description: "Destruye 1000 / 5000 / 10000 toneladas del terreno.",
    tiers: [1000, 5000, 10000],
    unit: "T",
    scope: "global",
    metric: "terrainTons",
  },
  {
    code: "ACH-006",
    title: "Tocaorbitales",
    description: "Ataca al menos una vez a todos los jugadores de la partida.",
    tiers: [1],
    unit: "MATCHES",
    scope: "match",
    metric: "hitAllPlayers",
  },
  {
    code: "ACH-007",
    title: "Machaca orbitales",
    description: "Golpea a jugadores 100 / 500 / 1000 veces.",
    tiers: [100, 500, 1000],
    unit: "HITS",
    scope: "global",
    metric: "playerHits",
  },
  {
    code: "ACH-008",
    title: "Soy mejor que tú",
    description: "Logra una puntuación de 10.000 / 20.000 / 50.000.",
    tiers: [10000, 20000, 50000],
    unit: "PTS",
    scope: "match",
    metric: "score",
  },
  {
    code: "ACH-009",
    title: "Debería salir a tocar el césped",
    description: "Alcanza una puntuación total de 500.000 / 1.000.000 / 5.000.000.",
    tiers: [500000, 1000000, 5000000],
    unit: "PTS",
    scope: "global",
    metric: "totalScore",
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
