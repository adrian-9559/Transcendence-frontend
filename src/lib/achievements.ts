import { cache } from "react";
import { ApiError, bearer, call } from "@/lib/api-client";
import { type Achievement } from "@/data/achievements";
import { readAccessToken } from "@/lib/session";

/**
 * `GET /api/achievements` — el catálogo entero con el progreso del
 * piloto encima, fila a fila.
 *
 * El catálogo manda el backend (tabla `achievements`, §2 de
 * `docs/LOGROS.md`) y no este proyecto: un logro nuevo se crea con un
 * `INSERT` y la web lo enseña sin desplegar nada. Por eso aquí **no**
 * se filtra contra la copia local —una fila con un código desconocido
 * es el backend añadiendo logros, no un error—; lo que se filtra es lo
 * que no se puede pintar: sin código, sin título o sin umbrales.
 *
 * La copia de `src/data/achievements.ts` no se llega a tocar si la
 * ruta contesta: solo se usa cuando no lo hace (404 → `missing`,
 * cualquier otro fallo → `down`), que es cuando la pantalla enseña los
 * logros con el progreso a cero y el aviso de que nadie está midiendo.
 * Ninguno de los dos fallos se lanza: los logros no son razón para que
 * el perfil deje de abrirse.
 */

export type AchievementRow = Achievement & {
  value: number;
  /** Last progress update supplied by the API; older responses may omit it. */
  updatedAt?: string;
};

export type AchievementsState =
  /** El backend mandó su catálogo con el valor de cada logro. */
  | {
      status: "ok";
      rows: AchievementRow[];
      /** Piloto dueño del progreso cuando se pidió `?userId=` ajeno. */
      pilot?: { id: string; name: string | null };
    }
  /** 404: el backend todavía no expone la ruta. */
  | { status: "missing" }
  /**
   * 200 con la lista vacía: la ruta contesta pero no manda el
   * catálogo (§4 de `docs/LOGROS.md` pide las nueve filas con
   * `value: 0`, no `[]`). Pintar una rejilla vacía con el contador a
   * `00 / 00` sería peor que enseñar la copia local con su aviso, así
   * que se trata como «contestó, pero esto no es lo que pedimos».
   */
  | { status: "no-catalog" }
  /**
   * Cualquier otro fallo: caída, 401, 500, respuesta con forma rara.
   * `detail` es `STATUS CÓDIGO` —lo enseña la pantalla— para que un
   * «no responde» no sea un muro: «502 API_BAD_SHAPE» y «401
   * UNAUTHORIZED» son dos averías distintas y se arreglan en sitios
   * distintos.
   */
  | { status: "down"; detail: string };

/** Un texto del backend, o `null` si no lo es. */
function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Los umbrales de un logro: números ≥ 0, sin huecos y de menor a
 * mayor.
 *
 * Se normalizan aquí y no se confía en el orden que llegue porque los
 * niveles I/II/III se pintan por posición en la lista: una lista
 * desordenada no sería un problema de formato, sería el nivel III
 * enseñando el umbral del nivel I.
 */
function toTiers(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;

  const tiers = [
    ...new Set(
      value.filter(
        (item): item is number =>
          typeof item === "number" && Number.isFinite(item) && item >= 0,
      ),
    ),
  ].sort((a, b) => a - b);

  return tiers.length > 0 ? tiers : null;
}

/** Una fila del catálogo, o `null` si no se puede pintar. */
function toRow(raw: unknown): AchievementRow | null {
  if (typeof raw !== "object" || raw === null) return null;

  const item = raw as Record<string, unknown>;
  const code = str(item.code);
  const title = str(item.title);
  // La descripción puede venir vacía —un logro sin texto sigue siendo
  // pintable—, así que solo se exige que sea un string.
  const description =
    typeof item.description === "string" ? item.description : null;
  const tiers = toTiers(item.tiers);

  if (!code || !title || description === null || !tiers) return null;

  const scope = item.scope === "match" ? "match" : "global";
  const mode =
    item.mode === "landing" || item.mode === "race" ? item.mode : undefined;
  const value =
    typeof item.value === "number" && Number.isFinite(item.value) && item.value >= 0
      ? item.value
      : 0;
  const rawUpdatedAt = str(item.updatedAt) ?? str(item.updated_at);
  const updatedAt =
    rawUpdatedAt && Number.isFinite(Date.parse(rawUpdatedAt))
      ? rawUpdatedAt
      : undefined;

  return {
    code,
    title,
    description,
    tiers,
    unit: str(item.unit) ?? "",
    scope,
    ...(mode ? { mode } : {}),
    metric: str(item.metric) ?? "",
    value,
    ...(updatedAt ? { updatedAt } : {}),
  };
}

function toRows(data: unknown): AchievementRow[] {
  const list =
    typeof data === "object" && data !== null
      ? (data as { achievements?: unknown }).achievements
      : null;

  if (!Array.isArray(list)) {
    // El sobre es correcto pero dentro no hay lista: eso es un backend
    // que cambió de forma, no «no hay progreso», y pintarlo todo con la
    // copia local sería esconder el cambio.
    throw new ApiError(502, "API_BAD_SHAPE", "The API returned no achievement list");
  }

  const seen = new Set<string>();
  const rows: AchievementRow[] = [];

  for (const raw of list) {
    const row = toRow(raw);

    // Un código repetido cuenta la primera vez: React pinta por código
    // y dos filas iguales serían dos tarjetas con la misma clave.
    if (!row || seen.has(row.code)) continue;

    seen.add(row.code);
    rows.push(row);
  }

  if (rows.length === 0 && list.length > 0) {
    // Lista llena y ninguna fila pintable: el backend manda otra cosa y
    // decir «0 desbloqueados» sería mentir sobre esa diferencia.
    throw new ApiError(502, "API_BAD_SHAPE", "No achievement row could be read");
  }

  return rows;
}

export const getAchievements = cache(
  async (userId?: string): Promise<AchievementsState> => {
    const accessToken = await readAccessToken();

    // Inalcanzable desde el perfil —`requireUser` ya pidió el piloto—,
    // pero sin token no hay a quién preguntar y eso es «no responde»,
    // no «no existe».
    if (!accessToken) return { status: "down", detail: "NO SESSION TOKEN" };

    try {
      const path = userId
        ? `/api/achievements?userId=${encodeURIComponent(userId)}`
        : "/api/achievements";
      const data = await call<unknown>(path, {
        headers: bearer(accessToken),
      });

      const rows = toRows(data);
      const rawPilot =
        typeof data === "object" && data !== null
          ? (data as { pilot?: unknown }).pilot
          : null;
      const pilot =
        typeof rawPilot === "object" && rawPilot !== null
          ? {
              id: str((rawPilot as { id?: unknown }).id) ?? "",
              name:
                typeof (rawPilot as { name?: unknown }).name === "string"
                  ? ((rawPilot as { name: string }).name as string)
                  : null,
            }
          : undefined;

      // Un catálogo vacío es posible solo en una base de datos sin
      // logros sembrados, que no es este caso: se prefiere la copia
      // local con su aviso a una rejilla en blanco.
      return rows.length > 0
        ? { status: "ok", rows, ...(pilot?.id ? { pilot } : {}) }
        : { status: "no-catalog" };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return { status: "missing" };
      }

      return { status: "down", detail: describe(error) };
    }
  },
);

/** El fallo en una línea: `502 API_BAD_SHAPE`, o lo que sea. */
function describe(error: unknown): string {
  if (error instanceof ApiError) return `${error.status} ${error.code}`;

  return "NO ANSWER";
}
