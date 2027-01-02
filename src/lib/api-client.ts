/**
 * El transporte hacia el backend, y solo eso.
 *
 * Vive en su propio módulo porque lo necesitan los dos clientes de
 * servidor que hay: el de autenticación (`api.ts`) y el de amigos y
 * chat (`social.ts`). Los dos hablan con el mismo backend, reciben el
 * mismo sobre `{ success, data, error }` y fallan de la misma manera, y
 * decidir todo eso dos veces es exactamente como un día el chat empieza
 * a tratar un 404 como un 503 y nadie sabe por qué.
 *
 * ── POR QUÉ NO ES `NEXT_PUBLIC_API_URL` EN REALIDAD ─────────────
 * El nombre dice `NEXT_PUBLIC_` pero el módulo es de servidor, y esa
 * contradicción es deliberada: lo que se ha puesto de `NEXT_PUBLIC_`
 * es el prefijo, no el hecho de que sea público. La URL sí llega al
 * bundle del navegador —el chat abre un WebSocket contra ella— pero
 * lo que viaja al backend es el access token, y ese solo existe
 * dentro de la cookie cifrada. Que una URL pública en el bundle no
 * obliga a que lo sea el token que viaja con ella.
 *
 * Como en `api.ts`, nada de esto debe acabar en un bundle de
 * navegador: sus importadores son todos de servidor.
 */

/** Un fallo de la API con su status y su código estable. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Base pública del backend, la del navegador: solo para derivar URLs
 * de WebSocket que el navegador debe poder resolver. En Docker NO
 * sirve para llamar al backend desde el servidor (allí `localhost`
 * es el propio contenedor frontend): para eso está `apiBase`.
 */
export function publicApiBase(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim();

  if (!url) {
    throw new ApiError(
      500,
      "NEXT_PUBLIC_API_URL_MISSING",
      "NEXT_PUBLIC_API_URL is not set — the browser cannot reach the backend",
    );
  }

  return url.replace(/\/+$/, "");
}

/**
 * Falla pronto y en claro si no hay URL de backend alcanzable desde
 * el servidor. En Docker/compose se fija `BACKEND_API_URL` a la red
 * interna (`http://backend:3000`); fuera de Docker se reutiliza la
 * pública, que en dev y en Vercel también es alcanzable por el
 * servidor. Sin esto el primer login fallaría con un
 * `fetch` de `undefined/undefined`.
 */
export function apiBase(): string {
  const url =
    process.env.BACKEND_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim();

  if (!url) {
    throw new ApiError(
      500,
      "NEXT_PUBLIC_API_URL_MISSING",
      "NEXT_PUBLIC_API_URL is not set — the frontend cannot reach the backend",
    );
  }

  return url.replace(/\/+$/, "");
}

type Envelope<T> =
  | { success: true; data: T; error: null }
  | {
      success: false;
      data: null;
      error: { code: string; message: string; details?: unknown };
    };

function isEnvelope(value: unknown): value is Envelope<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    "error" in value
  );
}

/**
 * Una llamada a la API. Desenvuelve el sobre y convierte cualquier
 * fallo en `ApiError`, de modo que quien llama solo tiene que mirar el
 * status y nunca soupar JSON ni peticiones que se quedaron colgadas.
 *
 * `cache: "no-store"` no es opcional aquí: una respuesta de login o de
 * `/me` cacheada por el fetch de Next significaría un token viejo
 * servido como fresco, que es la clase de fallo que en autenticación no
 * se perdona.
 *
 * El backend duerme cuando nadie lo usa (plan gratuito de Render): el
 * primer intento lo despierta y tarda hasta ~un minuto en responder.
 * Por eso hay `timeoutMs` largo y reintento ante fallos sin respuesta
 * (red caída, timeout) o 5xx: si el primer intento despertó al
 * servidor, el segundo ya lo pilla caliente. El backoff de 20 s cubre
 * el arranque (~10-20 s en Render); el timeout de 45 s cubre el caso
 * en que el primer intento se queda colgado esperando al despertar.
 * Solo se reintenta sin respuesta, con 5xx o con una respuesta que no
 * es JSON (la página de despertar de Render) —nunca con 4xx, donde
 * repetir el mismo body no cambia nada— y el reintento se pide
 * explícito (`retries: 1`) porque no todo POST es idempotente (una
 * partida reenviada contaría dos veces): lo usan el login, el
 * registro y Google, que sí lo son.
 */
export async function call<T>(
  path: string,
  init: RequestInit = {},
  opts: { timeoutMs?: number; retries?: number } = {},
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 45_000;
  const retries = opts.retries ?? 0;

  let attempt = 0;

  for (;;) {
    let response: Response;

    try {
      response = await fetch(`${apiBase()}${path}`, {
        ...init,
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { Accept: "application/json", ...init.headers },
      });
    } catch {
      // `fetch` solo lanza si no hubo respuesta: DNS, conexión
      // rechazada, timeout (AbortError) o el backend aún despertando.
      // No hay status que enseñar, así que se reporta como servicio
      // no disponible… salvo que quede reintento.
      if (attempt < retries) {
        attempt++;
        await sleep(20_000);
        continue;
      }

      throw new ApiError(
        503,
        "API_UNREACHABLE",
        "The server is waking up — wait a few seconds and try again",
      );
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      // No-JSON: típico de Render despertando (página HTML/503 vacío del
      // proxy), no del backend. Mismo reintento que ante un 5xx: al
      // segundo intento el servicio ya suele estar arriba y responder
      // el sobre JSON de verdad.
      if (attempt < retries) {
        attempt++;
        await sleep(20_000);
        continue;
      }
      throw new ApiError(
        502,
        "API_BAD_RESPONSE",
        "The service returned an unreadable response",
      );
    }

    if (!isEnvelope(body)) {
      throw new ApiError(502, "API_BAD_SHAPE", "Unexpected response shape from the API");
    }

    if ((!response.ok || !body.success) && response.status >= 500 && attempt < retries) {
      attempt++;
      await sleep(20_000);
      continue;
    }

    if (!response.ok || !body.success) {
      const code = body.error?.code ?? "UNKNOWN";
      const message = body.error?.message ?? "The service is unavailable";
      throw new ApiError(response.status || 502, code, message);
    }

    return body.data as T;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** `Bearer` con un token, que es como el backend authorizes todo. */
export function bearer(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

/** `Bearer` y `Content-Type`, para lo que además lleva cuerpo. */
export function jsonBearer(accessToken: string): Record<string, string> {
  return {
    ...bearer(accessToken),
    "Content-Type": "application/json",
  };
}