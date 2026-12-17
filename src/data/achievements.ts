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
 *  - **Respaldo.** Si la ruta del backend no responde, la web enseña
 *    estos logros con su texto y el progreso a cero, en vez de una
 *    pantalla vacía (es lo que hace la sección del perfil).
 *  - **Semilla.** Es la fuente de la que se copió a la tabla: el
 *    `INSERT` de `docs/LOGROS.md` y la migración
 *    `0005_race_achievements.sql` salen de aquí. Si se cambia un
 *    umbral, se cambia en los dos sitios —el papel lo dice—.
 *
 * Los textos y umbrales de la tabla mandan siempre que lleguen: si el
 * backend enseña un logro con un título distinto al de aquí, gana el
 * del backend. Aquí solo se pinta lo que no llega de allí. Esta es una
 * copia fiel del catálogo actual (ACH-001…013, con los umbrales
 * recalibrados el 16/12/2026 y los de carrera añadidos el 17/12/2026).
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
   * La métrica de la que nace el valor, con el nombre con el que la
   * alimenta el backend (campo de `POST /api/matches`, o métrica de
   * carrera del árbitro, `docs/LOGROS.md`). La UI no la usa: está aquí
   * para que la semilla de la tabla y los productores de progreso no
   * se desincronicen sin que nadie lo vea.
   */
  metric: string;
};

export const achievements: Achievement[] = [
  {
    code: "ACH-001",
    title: "The Fast and the Furious",
    description: "Alcanza una velocidad de 5 / 9 / 14.",
    tiers: [5, 9, 14],
    unit: "U/S",
    scope: "global",
    metric: "maxSpeed",
  },
  {
    code: "ACH-002",
    title: "Controlador aéreo",
    description:
      "Mantén una velocidad media de 3 / 5 / 7 durante una partida en el modo aterrizaje.",
    tiers: [3, 5, 7],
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
    description: "Recorre 1.000 / 5.000 / 15.000 km.",
    tiers: [1000, 5000, 15000],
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
    description: "Logra una puntuación de 3.000 / 6.500 / 11.000.",
    tiers: [3000, 6500, 11000],
    unit: "PTS",
    scope: "match",
    metric: "score",
  },
  {
    code: "ACH-009",
    title: "Debería salir a tocar el césped",
    description: "Alcanza una puntuación total de 100.000 / 300.000 / 750.000.",
    tiers: [100000, 300000, 750000],
    unit: "PTS",
    scope: "global",
    metric: "totalScore",
  },
  {
    code: "ACH-010",
    title: "Primer cara a cara",
    description: "Termina tu primera carrera multijugador.",
    tiers: [1],
    unit: "RACES",
    scope: "global",
    metric: "racePlayed",
  },
  {
    code: "ACH-011",
    title: "Cabeza a cabeza",
    description: "Gana 1 / 5 / 15 carreras multijugador.",
    tiers: [1, 5, 15],
    unit: "WINS",
    scope: "global",
    metric: "raceWins",
  },
  {
    code: "ACH-012",
    title: "Aterrizaje de seda",
    description: "Aterriza limpio 1 / 10 / 25 veces en modo carrera.",
    tiers: [1, 10, 25],
    unit: "LANDINGS",
    scope: "global",
    metric: "raceCleanLandings",
  },
  {
    code: "ACH-013",
    title: "Ni contigo ni sin ti",
    description: "Empata 1 / 3 / 10 carreras multijugador.",
    tiers: [1, 3, 10],
    unit: "DRAWS",
    scope: "global",
    metric: "raceDraws",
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
