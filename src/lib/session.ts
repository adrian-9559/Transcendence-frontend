import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { cookies } from "next/headers";
import {
  encodeHint,
  HINT_COOKIE,
  SESSION_COOKIE,
  toSessionUser,
  type SessionUser,
} from "@/lib/session-keys";

/**
 * La sesión abierta, en la cookie `ll.session`.
 *
 * Lo que va dentro son los dos tokens de Supabase, y eso no puede vivir
 * en `localStorage`: el modelo de sesión del backend dice literalmente
 * que el `refreshToken` no debe guardarse en el cliente sin cifrar, y
 * `localStorage` es legible por cualquier script de la página. Por eso
 * esta cookie es `httpOnly` y además va cifrada con AES-256-GCM.
 *
 * Las dos defensas van juntas a propósito, porque defienden de
 * atacantes distintos. `httpOnly` tapa al que ya está dentro de la
 * página —un XSS, que es quien podría leer la cookie desde JavaScript—,
 * y el cifrado tapa al que se la lleva por otros lados: un `Set-Cookie`
 * en un log de un proxy, un volcado de memoria, el disco del navegador.
 * Cifrada sin `httpOnly` bastaría para casi todo, pero `httpOnly` sin
 * cifrar deja el `refreshToken` en base64 a un pelo de ser legible, y un
 * token de refresco legible es una sesión robada.
 */

export { HINT_COOKIE, SESSION_COOKIE };
export type { SessionUser };

/** Lo que viaja cifrado dentro de la cookie. */
interface SessionPayload {
  accessToken: string;
  refreshToken: string;
  /** Milisegundos desde época. */
  expiresAt: number;
  user: SessionUser;
}

/** Lo que se lee de vuelta: el usuario, sin los tokens. */
export interface Session {
  user: SessionUser;
  expiresAt: number;
}

/**
 * La clave sale de `SESSION_SECRET` por SHA-256, que es exactamente lo
 * que AES-256 quiere: 32 bytes. Derivar en vez de usar el secreto tal
 * cual evita depender de que quien lo generó acertó con la longitud, y
 * `openssl rand -base64 32` da 44 caracteres que no son 32 bytes.
 *
 * Se lee en cada llamada y no al cargar el módulo a propósito: en
 * desarrollo Next recarga los módulos sin recargar las variables de
 * entorno, y una clave cacheada de la primera carga sería una clave
 * vieja Firmando sesiones para siempre.
 */
function key(): Buffer {
  const secret = process.env.SESSION_SECRET?.trim();

  if (!secret) {
    throw new Error(
      "SESSION_SECRET is not set — run: openssl rand -base64 32, and put it in .env.local",
    );
  }

  return createHash("sha256").update(secret).digest();
}

/**
 * `iv · ciphertext · tag` en base64url, separado por puntos.
 *
 * El IV es aleatorio y nuevo en cada escritura: reutilizarlo con
 * AES-GCM no filtra la clave, pero sí revela si dos sesiones llevan el
 * mismo plaintext, que es justo lo que distingue a un login de otro.
 */
function seal(payload: SessionPayload): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);

  return [iv, body, cipher.getAuthTag()].map((part) => part.toString("base64url")).join(".");
}

/**
 * La vuelta de siempre. Devuelve `null` —no lanza— ante una cookie
 * corrupta, manipulada, de otra versión del formato o caducada, porque
 * todos esos casos significan lo mismo para quien pregunta: "no hay
 * sesión". Que el error fuera visible no aportaría nada, y lanzar
 * obligaría a distinguir cinco casos que aquí se tratan igual.
 */
function open(sealed: string | undefined): SessionPayload | null {
  if (!sealed) return null;

  const parts = sealed.split(".");
  if (parts.length !== 3) return null;

  try {
    const [iv, body, tag] = parts.map((part) => Buffer.from(part, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);

    const payload: unknown = JSON.parse(
      Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8"),
    );

    if (
      typeof payload !== "object" ||
      payload === null ||
      typeof (payload as SessionPayload).accessToken !== "string" ||
      typeof (payload as SessionPayload).refreshToken !== "string" ||
      typeof (payload as SessionPayload).expiresAt !== "number"
    ) {
      return null;
    }

    /* El usuario también se normaliza, y no se acepta como venga. Una
       cookie sellada antes de que el nombre —o los ajustes— entraran en
       el sobre los trae como `undefined`, y una escrita a mano puede
       traer cualquier cosa. `toSessionUser` los pasa por las listas del
       proyecto y decide qué es un usuario y qué no lo es, de modo que
       el `null` que promete el tipo es el `null` que sale de aquí, con
       cookies viejas y con cookies nuevas. */
    const user = toSessionUser((payload as SessionPayload).user);

    if (!user) return null;

    return { ...(payload as SessionPayload), user };
  } catch {
    // `final()` es donde GCM comprueba el tag: sin él, una cookie
    // editada a mano pasa por buena. Cualquier fallo de descifrado es un
    // `null`.
    return null;
  }
}

/** `secure` solo con https: en local el servidor va por http y la cookie se perdería. */
const secure = process.env.NODE_ENV === "production";

/**
 * Abre sesión: cifra los tokens, escribe la cookie de sesión y, al
 * lado, el duplicado legible por JavaScript para el dock.
 *
 * La caducidad de la cookie es la del access token, no una semana. Es
 * una limitación conocida y no un descuido: la sesión viviría más si
 * alguien guardara el `refreshToken`, y renewarla requiere un endpoint
 * de refresco que el backend todavía no expone. Prefiero una cookie que
 * caduca con su token —y un 401 claro— a una que sobreviva a lo único
 * que la puede renovar.
 */
export async function createSession(input: {
  user: SessionUser;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}): Promise<void> {
  const expires = new Date(input.expiresAt);
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE, seal(input), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires,
  });

  if (input.user.email) {
    cookieStore.set(HINT_COOKIE, encodeHint(input.user.email), {
      httpOnly: false,
      secure,
      sameSite: "lax",
      path: "/",
      expires,
    });
  }
}

/**
 * Vuelve a sellar la cookie con otra identidad y nada más.
 *
 * Existe para los ajustes: cuando se guardan, el backend responde con lo
 * que ha quedado de verdad, y la cookie —que lleva su copia del usuario—
 * se queda vieja si no se reescribe. Y una cookie vieja no falla de forma
 * visible: solo se nota cuando el backend no responde y `verifySession`
 * cae a su copia de reserva, que es justo cuando un dato desactualizado
 * no se distingue de uno bueno.
 *
 * Los tokens y la caducidad no se tocan: no hay token nuevo —el refresh
 * aún no existe en el backend— y alargar la vida de la cookie al guardar
 * un ajuste sería dar más sesión de la que el token realmente sostiene.
 */
export async function updateSessionUser(user: SessionUser): Promise<void> {
  const sealed = (await cookies()).get(SESSION_COOKIE)?.value;
  const payload = sealed ? open(sealed) : null;

  /* Sin cookie, o con una que ya no descifra, no hay nada que
     actualizar. No es un error: quien llama ya comprobó que la había. */
  if (!payload) return;

  (await cookies()).set(SESSION_COOKIE, seal({ ...payload, user }), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: new Date(payload.expiresAt),
  });
}

/**
 * Lee la sesión, o `null` si no la hay.
 *
 * No borra una sesión caducada al pasar. Se podría, pero `.delete()`
 * solo está permitido en Route Handlers y Server Actions, y esta función
 * se llama también desde un Server Component, donde borrarla lanzaría.
 * Y no hace falta: la cookie lleva su propia `expires`, así que el
 * navegador ya se la tira solo, y un login posterior la sobrescribe sin
 * estorbar.
 */
export async function readSession(): Promise<Session | null> {
  const store = await cookies();
  const payload = open(store.get(SESSION_COOKIE)?.value);

  if (!payload) return null;

  return payload.expiresAt > Date.now()
    ? { user: payload.user, expiresAt: payload.expiresAt }
    : null;
}

/**
 * El access token de la sesión, o `null`.
 *
 * Vive solo en el servidor, y de aquí al cliente no sale nada más que
 * un `SessionUser`: los tokens sirven para hablar con el backend en
 * nombre del piloto, nunca para decidir en el navegador. Que sea una
 * función aparte y no parte de lo que devuelve `readSession` es
 * deliberado —si viajara en ese objeto, cualquier componente que
 * pintara el perfil acabaría con el token al alcance—.
 */
export async function readAccessToken(): Promise<string | null> {
  const payload = open((await cookies()).get(SESSION_COOKIE)?.value);

  if (!payload || payload.expiresAt <= Date.now()) return null;

  return payload.accessToken;
}

/** Cierra sesión borrando las dos cookies. */
export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete(HINT_COOKIE);
}

/**
 * Si el valor recibido es una sesión que descifra y no ha caducado.
 *
 * La usa el proxy, que decide en cada request y no puede pagar una ida a
 * la API de Auth por ruta prefijada —una sola operación de AES, en
 * memoria, es lo único que se permite ahí—. Que la cookie descifre no
 * significa que su token siga vivo en el servidor de Auth: eso lo
 * comprueba `verifySession`, en el DAL, contra la fuente. Aquí solo se
 * responde "hay algo que comprobar", que es la comprobación optimista
 * que el proxy debe hacer y ninguna más.
 */
export function hasSessionCookie(value: string | undefined): boolean {
  const payload = open(value);
  return payload !== null && payload.expiresAt > Date.now();
}