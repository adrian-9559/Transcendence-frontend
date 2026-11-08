import { readPilotAvatar, type PilotAvatar } from "@/data/eye";
import { isThemeId, type ThemeId } from "@/data/themes";
import { apiUpdateSettings } from "@/lib/api";
import { getSession } from "@/lib/dal";
import { readAccessToken, updateSessionUser } from "@/lib/session";

/**
 * `PATCH /api/auth/settings` — guarda el theme y/o el avatar de esta
 * cuenta.
 *
 * Por qué una ruta propia y no un `fetch` del navegador al backend: el
 * access token vive solo en la cookie cifrada, que es `httpOnly`, y
 * `lib/api.ts` es un módulo de servidor por diseño. El navegador no
 * tiene con qué llamar al backend ni aunque quisiera, así que esta ruta
 * es el puente: abre la cookie, llama al backend con el token, deja la
 * copia del usuario que lleva la propia cookie al día y devuelve lo que
 * el backend dice que ha quedado.
 *
 * De paso, el `PATCH` no necesita que el navegador esté vivo, que es lo
 * que hace que este camino no dependa de un cliente.
 */

/* Escribe cookies y habla con el backend: nada de esto se puede cachear. */
export const dynamic = "force-dynamic";

/** Lo que el navegador envía: theme y/o avatar, al menos uno. */
type Patch = {
  theme?: string | null;
  avatar?: { shape?: unknown; eyes?: unknown; color?: unknown } | null;
};

function refuse(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request): Promise<Response> {
  const accessToken = await readAccessToken();

  if (!accessToken) {
    return refuse(401, "Not signed in");
  }

  const body: Patch = await request.json().catch(() => ({}));

  /* Se valida aquí con las listas del proyecto y no solo en el backend,
     por dos razones. Una es la latencia: un valor que no es de las
     nuestras se rechaza sin gastar una ida y vuelta para que el
     servidor diga lo mismo. La otra es la duplicación —los enums están
     escritos a mano en los dos lados y se desincronizan solos—, y el
     aviso que importa es "ese color no existe en el backend, hay que
     añadirlo en los dos sitios", no un 400 genérico.
     El avatar además tiene que venir entero, porque en la base de datos
     las dos columnas van juntas. */
  const input: { theme?: ThemeId; avatar?: PilotAvatar } = {};

  if (body.theme !== undefined && body.theme !== null) {
    if (!isThemeId(body.theme)) {
      return refuse(400, "Unknown theme");
    }

    input.theme = body.theme;
  }

  if (body.avatar !== undefined && body.avatar !== null) {
    /* `readPilotAvatar` ya devuelve `null` para lo que no sea un objeto
       con las dos mitades válidas, así que un `avatar: "hola"` cae aquí
       sin un tipo que lo compruebe. */
    const avatar = readPilotAvatar(body.avatar);

    if (!avatar) {
      return refuse(400, "Unknown avatar");
    }

    input.avatar = avatar;
  }

  /* El backend exige al menos un campo, y lo exige por algo: un PATCH
     vacío no es "no cambies nada", es una llamada que no significa nada
     y que todavía así llega a la fila y le pone fecha. */
  if (input.theme === undefined && input.avatar === undefined) {
    return refuse(400, "Nothing to save");
  }

  const session = await getSession();

  try {
    const settings = await apiUpdateSettings(accessToken, input);

    /* La cookie guarda su propia copia del usuario y se acaba de
       quedar vieja. Se actualiza con lo que el backend devolvió —que es
       la fila entera, ya fusionada con lo que no se envió— y no con lo
       que se mandó, que es solo una parte. */
    if (session) {
      await updateSessionUser({ ...session.user, ...settings });
    }

    return Response.json(settings, { headers: { "Cache-Control": "no-store" } });
  } catch {
    /* Sin detalle. Un 400 del backend aquí significa que sus enums ya no
       cuadran con los del proyecto, y eso lo tiene que ver quien lo
       escribe, no quien está cambiando el color de la página. */
    return refuse(503, "The settings could not be saved");
  }
}
