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
 * Falla pronto y en claro si `NEXT_PUBLIC_API_URL` no está puesta. Sin esto el
 * primer login fallaría con un `fetch` de `undefined/undefined`, que no
 * dice ni qué variable falta ni dónde mirar.
 */
export function apiBase(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim();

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
 */
export async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${apiBase()}${path}`, {
      ...init,
      cache: "no-store",
      headers: { Accept: "application/json", ...init.headers },
    });
  } catch {
    // `fetch` solo lanza si no hubo respuesta: DNS, conexión rechazada,
    // el backend apagado. No hay status que enseñar, así que se reporta
    // como servicio no disponible.
    throw new ApiError(503, "API_UNREACHABLE", "The service is unavailable");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(
      502,
      "API_BAD_RESPONSE",
      "The service returned an unreadable response",
    );
  }

  if (!isEnvelope(body)) {
    throw new ApiError(502, "API_BAD_SHAPE", "Unexpected response shape from the API");
  }

  if (!response.ok || !body.success) {
    const code = body.error?.code ?? "UNKNOWN";
    const message = body.error?.message ?? "The service is unavailable";
    throw new ApiError(response.status || 502, code, message);
  }

  return body.data as T;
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