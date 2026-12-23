/**
 * El sobre de las rutas propias de este sitio.
 *
 * El backend ya contesta con `{ success, data, error }` y desenvolverlo
 * es cosa de `api-client.ts`, en el servidor. Estas rutas son otra
 * cosa: las que este Next se inventa para dejarle al navegador lo que
 * la cookie `httpOnly` no le deja ver. El navegador habla con ellas, así
 * que el sobre que contestan necesita un normalizador que viva en el
 * navegador, y ese es el que está aquí.
 *
 * `ok` y `fail` son de servidor —las usan los Route Handlers— y `ask`
 * es de cliente. En el mismo archivo porque el formato es el mismo, y
 * separarlos dejaría la mitad de la garantía en un sitio y la otra
 * mitad en otro: es la clase de duplicación que luego se rompe sola.
 */

import { isLocale, translateMessage } from "./i18n";

export type BridgeOk<T> = { ok: true; data: T };
export type BridgeFail = { ok: false; error: string; status: number };
export type Bridge<T> = BridgeOk<T> | BridgeFail;

/**
 * Respuesta del puente con longitud explícita.
 *
 * Sin `Content-Length` el servidor la sirve chunked, y el wrapper
 * de descargas de Unity (el que usa cada `UnityWebRequest`, p. ej.
 * el POST de fin de partida) avisa por consola en cada respuesta:
 * "[UnityCache] Response is served without Content-Length header".
 * Serializando aquí el cuerpo y declarando su longitud byte a byte
 * ese aviso desaparece y el cliente sabe cuánto falta por llegar.
 */
function jsonResponse(payload: unknown, status: number): Response {
  const body = JSON.stringify(payload);

  return new Response(body, {
    status,
    headers: {
      "Content-Type": "application/json",
      "Content-Length": String(Buffer.byteLength(body)),
      "Cache-Control": "no-store",
    },
  });
}

/** Un 200 con su dato. Nunca se cachea: todo lo que pasa por aquí es de sesión. */
export function ok<T>(data: T, status = 200): Response {
  return jsonResponse({ ok: true, data } satisfies BridgeOk<T>, status);
}

/**
 * Un error con su status y un texto que se pueda enseñar.
 *
 * El texto es para quien está usando la pantalla, así que lo escribe
 * quien declara el error —una ruta, no una biblioteca— y no se sacude
 * ningún detalle del backend por el camino. El status sí se conserva,
 * porque hay Distinto entre «no hay amistad con esa persona» (404) y
 * «ya sois amigos» (409), y quien llama reacciona distinto a cada uno.
 */
export function fail(status: number, error: string): Response {
  return jsonResponse({ ok: false, error, status } satisfies BridgeFail, status);
}

/**
 * El status con el que falló el backend, o `0` si no se sabe.
 *
 * Las rutas propias reciben `ApiError` de `api-client.ts` y lo
 * envuelven en su propia respuesta. Para decidir cuál hace falta el
 * status —«no hay amistad» y «ya sois amigos» son cosas distintas para
 * quien está en la pantalla—, así que leerlo tiene que ser fácil y no un
 * `instanceof` de cada clase de error que existe por el camino.
 */
export function backendStatus(error: unknown): number {
  if (typeof error !== "object" || error === null || !("status" in error)) return 0;

  const status = Number((error as { status: unknown }).status);

  return Number.isInteger(status) ? status : 0;
}

/**
 * Un fallo de una ruta propia, con el status que el servidor le dio.
 *
 * Se lanza en vez de devolverse como valor porque todas las llamadas lo
 * tratan igual —no hay ni un `if` de comprobación— y porque un rechazo
 * sin capturar conserva nombre y mensaje en la consola, que es justo lo
 * que hace falta para no perder un fallo de verdad.
 */
export class BridgeError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "BridgeError";
    this.status = status;
  }
}

/**
 * Una llamada a una ruta propia de este sitio, ya desenvuelta.
 *
 * Un cuerpo que no tiene la forma —una página de error de Next, un 404
 * del proxy, un corte a medias— es un 502 y no un `null` que alguien
 * acabe pintando como si fuera una lista vacía.
 */
/**
 * Las rutas `/api/*` escriben sus fallos en inglés; el navegador los
 * enseña en el idioma de la página (`<html lang>`, que mantiene el
 * provider). Un mensaje que no está en los diccionarios pasa tal cual.
 */
function pageMessage(message: string): string {
  if (typeof document === "undefined") return message;
  const lang = document.documentElement.lang;
  return isLocale(lang) ? translateMessage(message, lang) : message;
}

export async function ask<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;

  try {
    response = await fetch(path, {
      ...init,
      cache: "no-store",
      headers: { Accept: "application/json", ...init.headers },
    });
  } catch {
    throw new BridgeError(503, pageMessage("The site is unreachable"));
  }

  let body: unknown;

  try {
    body = await response.json();
  } catch {
    throw new BridgeError(502, pageMessage("The site returned an unreadable response"));
  }

  if (typeof body !== "object" || body === null || !("ok" in body)) {
    throw new BridgeError(502, pageMessage("Unexpected response shape from the site"));
  }

  const bridge = body as Bridge<T>;

  if (!bridge.ok) {
    throw new BridgeError(bridge.status, pageMessage(bridge.error));
  }

  return bridge.data;
}