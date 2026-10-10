import type { Peer, Presence } from "@/lib/chat";

/**
 * Los hilos de mentira del chat.
 *
 * Siguen la misma costumbre que `leaderboard.ts` y `achievements.ts`: son
 * datos escritos a mano para poder diseñar la pantalla antes de que exista
 * el módulo. La diferencia es que aquí no los importa nadie directamente —
  `lib/chat.ts` es quien los lee y quien normaliza lo que sale—, porque
 * cuando el backend tenga el chat lo que se cambia es esa implementación
 * y no la página ni los componentes.
 *
 * De ahí que lo de aquí esté tipado con los tipos del CONTRATO y no con
 * los suyos: si un hilo de mentira no encaja en la forma que el backend
 * tendrá que cumplir, es este archivo el que avisa.
 */

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/* Las marcas de tiempo son relativas al momento de cargar el módulo y no
   fechas escritas a mano. Un "14:02" de ayer se leería hoy como un error
   dentro de tres días, y una hora inventada hay que tocarla a mano cada
   vez que se abre el chat a probar. */
const now = Date.now();

/* Los pilotos. `hue` es el acento con el que se dibuja su ojo, y es un
   `ThemeId` y no un hexadecimal suelto a propósito: los siete valores de
   esa lista son los siete acentos que `globals.css` ya define, así que la
   multitud del chat sale de la paleta del proyecto sin que aquí haya ni un
   color escrito — y el día que se retoque un acento en la paleta, estas
   cabezas cambian con él. */
export const peers: Peer[] = [
  {
    id: "pilot-void-walker",
    name: "VOID_WALKER",
    hue: "magenta",
    avatar: { shape: "Star", eyes: "Rings" },
    presence: "online",
  },
  {
    id: "pilot-ada",
    name: "ADA_92",
    hue: "lime",
    avatar: { shape: "Flower", eyes: "Sparkles" },
    presence: "online",
  },
  {
    id: "pilot-regolith",
    name: "REGOLITH",
    hue: "violet",
    avatar: { shape: "Hexagon", eyes: "Squares" },
    presence: "online",
  },
  {
    id: "pilot-apogee",
    name: "APOGEE_9",
    hue: "amber",
    avatar: { shape: "Cube", eyes: "Dots" },
    presence: "recently",
  },
  {
    id: "pilot-low-g",
    name: "LOW_G",
    hue: "cyan",
    avatar: { shape: "Ghost", eyes: "Diamonds" },
    presence: "recently",
  },
  {
    id: "pilot-nova",
    name: "NOVA_TAIL",
    hue: "crimson",
    avatar: { shape: "Pill", eyes: "Hearts" },
    presence: "offline",
  },
];

/** El par de conversation + piloto, que es lo que la lista dibuja. */
export interface ConversationSeed {
  id: string;
  peer: Peer;
  unread: number;
}

/* La lista empieza por la más reciente, que es como la pinta un chat de
   verdad: lo que acabas de escribir arriba. `lib/chat.ts` es quien la
   reordena cuando llega algo nuevo. */
export const conversationSeeds: ConversationSeed[] = [
  { id: "conv-void-walker", peer: peers[0], unread: 2 },
  { id: "conv-regolith", peer: peers[2], unread: 0 },
  { id: "conv-ada", peer: peers[1], unread: 0 },
  { id: "conv-apogee", peer: peers[3], unread: 1 },
  { id: "conv-low-g", peer: peers[4], unread: 0 },
  { id: "conv-nova", peer: peers[5], unread: 0 },
];

/**
 * Los hilos, por conversación.
 *
 * Un hilo puede estar VACÍO a propósito: el primero con el que hablas no
 * tiene mensajes, y esa pantalla hay que diseñarla igual que las otras.
 * Por eso `conv-low-g` está en la lista con cero líneas detrás.
 *
 * `author` es el id del piloto, y el del propio usuario está en todas
 * partes a la vez: no hay un "YO" reservado, porque el backend tendrá que
 * poder pintar un hilo que se lee desde otra cuenta.
 */
type ThreadSeed = { author: string; text: string; sentAt: number };

export const threadSeeds: Record<string, ThreadSeed[]> = {
  "conv-void-walker": [
    {
      author: "pilot-void-walker",
      text: "you still up?",
      sentAt: now - 42 * MIN,
    },
    {
      author: "me",
      text: "always. endless finally let me through 18000",
      sentAt: now - 38 * MIN,
    },
    {
      author: "pilot-void-walker",
      text: "no way",
      sentAt: now - 36 * MIN,
    },
    {
      author: "pilot-void-walker",
      text: "what were you holding on the descent angle",
      sentAt: now - 35 * MIN,
    },
    {
      author: "me",
      text: "about 12 degrees. and i left the throttle alone under 400m",
      sentAt: now - 31 * MIN,
    },
    {
      author: "pilot-void-walker",
      text: "that is cheating",
      sentAt: now - 4 * MIN,
    },
    {
      author: "pilot-void-walker",
      text: "screenshot or it did not happen",
      sentAt: now - 2 * MIN,
    },
  ],

  "conv-regolith": [
    {
      author: "pilot-regolith",
      text: "the leaderboard is showing placeholder scores again",
      sentAt: now - 5 * HOUR,
    },
    {
      author: "me",
      text: "yeah. the real ones land when the game module does",
      sentAt: now - 5 * HOUR + 90_000,
    },
    {
      author: "pilot-regolith",
      text: "fine. but the chat is real, which is more than i expected this week",
      sentAt: now - 4 * HOUR - 50 * MIN,
    },
    {
      author: "me",
      text: "the avatars came first for a reason",
      sentAt: now - 4 * HOUR - 44 * MIN,
    },
    {
      author: "pilot-regolith",
      text: "one thing though — can a pilot who never picked a shape still show up?",
      sentAt: now - 3 * HOUR - 12 * MIN,
    },
    {
      author: "me",
      text: "he gets the default cube. nobody is a blank row",
      sentAt: now - 3 * HOUR - 8 * MIN,
    },
  ],

  "conv-ada": [
    {
      author: "pilot-ada",
      text: "i finally found a flower that fits in 26px",
      sentAt: now - 26 * HOUR,
    },
    {
      author: "me",
      text: "that's my whole job title now",
      sentAt: now - 25 * HOUR - 40 * MIN,
    },
    {
      author: "pilot-ada",
      text: "try the ghost. it reads way better than the cube at nav size",
      sentAt: now - 22 * HOUR,
    },
  ],

  "conv-apogee": [
    {
      author: "pilot-apogee",
      text: "pushed the fixes for the session cookie, take a look when you can",
      sentAt: now - 2 * DAY - 3 * HOUR,
    },
  ],

  /* Sin una sola línea: el primer mensaje que le mandas a alguien que
     todavía no te ha escrito. */
  "conv-low-g": [],

  "conv-nova": [
    {
      author: "pilot-nova",
      text: "see you at the review",
      sentAt: now - 6 * DAY,
    },
    {
      author: "me",
      text: "bring the demo",
      sentAt: now - 6 * DAY + 20 * MIN,
    },
    {
      author: "pilot-nova",
      text: "always",
      sentAt: now - 6 * DAY + 26 * MIN,
    },
  ],
};

/**
 * Los estados de presencia que la interfaz sabe pintar.
 *
 * Tres y no dos a propósito: `recently` existe porque "en línea" y "no"
 * es una lectura que aguante un rato. Alguien que se fue hace cuatro
 * minutos no está igual de fuera que alguien que no aparece desde el lunes,
 * y entre los dos hay un sitio para el que no ha pasado nada y desde hace
 * poco.
 */
export const PRESENCES: Presence[] = ["online", "recently", "offline"];
