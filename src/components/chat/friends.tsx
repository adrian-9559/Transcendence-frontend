"use client";
import { useLanguage } from "@/components/i18n/language-provider";
import { DICTIONARIES, translateMessage, type DictKey } from "@/lib/i18n";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageSquare, UserPlus, UserX, X } from "lucide-react";
import { PilotMark } from "@/components/profile/pilot-mark";
import { PresenceDot } from "@/components/chat/presence-dot";
import { useAuth } from "@/components/auth/auth-provider";
import {
  acceptRequest,
  askToBeFriends,
  endFriendship,
  loadCircle,
  searchPilots,
  type Circle,
  type SearchResult,
} from "@/lib/friends";
import { PRESENCE_LABEL, presenceOf, usePresence } from "@/lib/presence";
import type { Pilot } from "@/lib/social-wire";

/**
 * La pantalla de amigos: buscar pilotos, mandar la flechita, y aceptar
 * o quitar las que ya están.
 *
 * ── POR QUÉ NO HAY CONFIRMACIÓN EN UNA VENTANA ──────────────────
 * Porque el backend no la pide. `POST /api/friends` responde 201 al
 * crear la solicitud y 200 si en realidad ha aceptado una cruzada, y en
 * los dos casos lo que cambia en la pantalla es lo mismo: el piloto pasa
 * a estar en tu lista. Preguntar «¿quieres añadirlo?» con un diálogo
 * encima añadiría un estado —«pendiente de confirmar»— que no existe en
 * el servidor y que solo se podría resolver con más peticiones.
 *
 * ── POR QUÉ EL BUSCADOR NO ESCRIBE HASTA QUE PARAS ─────────────
 * Porque el backend lo rechaza por debajo de dos caracteres y porque
 * una búsqueda por cada tecla es una búsqueda por cada tecla. El
 * retardo es de 300 ms, que es lo que tarda una mano en dejar de
 * escribir una palabra, no lo que tarda una máquina.
 *
 * ── Y POR QUÉ UN FALLO NO ES UNA LISTA VACÍA ───────────────────
 * Porque son cosas distintas y confundirlas miente sobre el mundo. Una
 * lista vacía dice «no hay nadie con ese nombre», y eso solo lo puede
 * decir una búsqueda que ha funcionado. Si el backend devuelve un 500 o
 * no hay red, lo que se sabe es que no se ha buscado, y decir «no hay
 * nadie» es afirmar que tu amigo no está registrado cuando sí lo está.
 *
 * Pasó de verdad: `GET /api/users` daba 500 y la pantalla enseñaba
 * «NOBODY WITH THAT NAME». El backend sigue roto —su ruta de búsqueda
 * está cableada al handler de borrado de cuenta—, así que ahora lo que
 * se ve es el fallo y un botón para reintentarlo. Cuando lo arreglen,
 * esto ni se nota.
 *
 * ── Y DÓNDE ESTÁN LOS GRUPOS ───────────────────────────────────
 * En el chat. Un grupo es una conversación y no una fila más de esta
 * pantalla: la lista de conversaciones es donde se empieza una, y el
 * botón de crear grupo vive ahí. Aquí no hay nada de grupos, y es
 * deliberado: esta pantalla es de amistades de dos, y un grupo de
 * cinco no se parece a ninguna de sus filas.
 *
 * ── Y EL ESTADO DE CADA PILOTO ─────────────────────────────────
 * Cada fila dice si el piloto está por aquí o no, con el mismo punto y
 * la misma regla que la cabecera del chat. No es presencia real —el
 * backend no la tiene—, sino lo que se deduce de su último inicio de
 * sesión, y la regla vive en `lib/presence.ts` para que las dos
 * pantallas no acaben diciendo cosas distintas del mismo piloto.
 */

const EMPTY: Circle = { friends: [], incoming: [], outgoing: [] };

/** Cuánto se espera a que se pare de escribir. */
const SEARCH_DELAY = 300;

/** Por debajo de esto no se busca: es el mismo mínimo que pone `/api/users`. */
const MIN_CHARS = 2;

/** Y por encima tampoco: es el tope al que recorta la ruta. */
const MAX_CHARS = 40;

export function Friends({
  back,
}: {
  /** El botón de volver a la lista, que solo existe en pantalla estrecha. */
  back?: React.ReactNode;
}) {
  const { t, tm } = useLanguage();
  const { user } = useAuth();
  const [tab, setTab] = useState<"friends" | "requests">("friends");
  const me = user?.id ?? null;

  /* `null` mientras no hay respuesta, como en el chat: una lista vacía
     es «no tienes amigos» y esto es «todavía no lo sé». */
  const [circle, setCircle] = useState<Circle | null>(null);

  /* El aviso de un fallo de red, que no es lo mismo que una lista
     vacía. Vive aparte porque es un estado distinto: la lista puede
     estar bien y el aviso ser de hace un minuto. */
  const [problem, setProblem] = useState<string | null>(null);

  const [term, setTerm] = useState("");

  /**
   * La última búsqueda que terminó, con la consulta a la que respondió.
   *
   * Guarda también `query` a propósito: es lo que permite distinguir
   * «estoy escribiendo otra cosa» de «esto ya no vale». Sin ella, un
   * resultado viejo se quedaría pintado debajo de un texto distinto,
   * que es la forma más confusa de tener un buscador roto.
   *
   * Lo que se guarda es el resultado COMPLETO —con su motivo si lo
   * tuvo— y no solo la lista. Con la lista sola, un fallo y un «no hay
   * nadie» son la misma cosa, y quien pinte no tiene manera de saber
   * cuál de las dos acaba de pasar.
   */
  const [found, setFound] = useState<{
    query: string;
    result: SearchResult;
  } | null>(null);

  /* Cuántas veces se ha reintentado a mano, para que el botón de
     reintentar pueda volver a lanzar la búsqueda. Va en el estado
     porque la búsqueda es un efecto, y un efecto solo se relanza si
     cambia algo de lo que depende. */
  const [retries, setRetries] = useState(0);

  /* ── los amigos ─────────────────────────────────────────────
     Una vez al montar, con el mismo `live` del resto del proyecto: dos
     navegaciones seguidas pueden devolver las respuestas en desorden y
     quedarse con la más antigua dejaría la pantalla mintiendo. */
  useEffect(() => {
    let live = true;

    void loadCircle().then(
      (loaded) => {
        if (!live) return;
        setCircle(loaded);
        /* Con alguien esperando respuesta se entra por ahí: es lo único
           de esta pantalla que pide algo. */
        if (loaded.incoming.length > 0) setTab("requests");
      },
      () => {
        if (!live) return;

        setCircle(EMPTY);
        setProblem(translateMessage("Friends could not be loaded. Reload to try again.", currentLocale()));
      },
    );

    return () => {
      live = false;
    };
  }, []);

  /* ── buscar ─────────────────────────────────────────────────
     El temporizador vive en una variable y no en un estado: es algo que
     hay que CANCELAR —cada tecla nueva lo cancela— y un estado cuyo
     único uso es eso se pone a sí mismo en la fila. */
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /* El número de pasada es lo que descarta las respuestas viejas. Es lo
     mismo que `live`, pero entre pasada y pasada: aquí el efecto NO se
     desmonta entre teclas, y por eso el flag de mount no basta. */
  const pass = useRef(0);

  /*
   * El efecto NO pinta nada: solo programa el temporizador y guarda el
   * resultado cuando vuelve. Todo lo que se ve —qué se está buscando,
   * si hay resultados, si está ocupada la búsqueda— sale de lo que hay
   * escrito y de lo que se respondió a ESA búsqueda, y se deriva.
   *
   * Un efecto que llama a `setState` al entrar pinta la mitad de la
   * pantalla con lo que todavía no sabe y la otra mitad con lo que sí, y
   * ese medio fotograma es el que hace que un buscador parpadee.
   */
  useEffect(() => {
    clearTimeout(pending.current);

    const wanted = term.trim();

    /* Demasiado corto: no se busca. Y no hace falta borrar el resultado
       anterior, porque lo que se muestra es el resultado cuya consulta
       coincide con la de ahora —y al no haber una, no se muestra
       ninguno—. */
    if (wanted.length < MIN_CHARS) return;

    const run = ++pass.current;

    pending.current = setTimeout(() => {
      /* `searchPilots` no rechaza: devuelve `failed` con su motivo, y
         se guarda tal cual. Antes, el fallo se convertía aquí en una
         lista vacía y la pantalla affirmaba «NOBODY WITH THAT NAME» sin
         haber buscado. */
      void searchPilots(wanted).then((result) => {
        if (run !== pass.current) return;

        setFound({ query: wanted, result });
      });
    }, SEARCH_DELAY);

    return () => clearTimeout(pending.current);
  }, [term, retries]);

  const query = term.trim();

  /* occupied = hay algo escrito que aún no tiene respuesta. Cubre los
     dos tiempos a la vez —el retardo de 300 ms y la ida al backend— con
     una sola comparación, y es la que hace que el rótulo de «buscando»
     aparezca mientras se escribe en vez de un rato después. */
  const searching = query.length >= MIN_CHARS && found?.query !== query;

  /* Lo que se sabe de la consulta ACTUAL. El `query` se compara otra vez
     aquí y no solo para `searching`: mientras hay una búsqueda en vuelo
     esto es `null`, y así el error de la búsqueda anterior no sigue
     puesto debajo de un texto que todavía no ha producido nada. */
  const result = !searching && found?.query === query ? found.result : null;

  /* ── las acciones ─────────────────────────────────────────────
     Todas hacen lo mismo en el mejor caso: cambian la lista y la vuelven
     a pedir. Pedirla en vez de parchearla en local es lo que garantiza
     que lo que se pinte es lo que el servidor tiene, y son peticiones
     pequeñas contra un backend que ya está pagado. La alternativa —
     mover la fila a mano — es la clase de fallo que hace dudar de una
     pantalla entera hasta que alguien recarga. */
  /* Abrir el chat de un amigo sin ensuciar la URL: el id viaja en
     el `sessionStorage` de la pestaña («ll.chat.with») y se navega a
     `/chat` pelado; el chat lo recoge una sola vez al montar. */
  const router = useRouter();
  const openChat = useCallback(
    (id: string) => {
      try {
        window.sessionStorage.setItem("ll.chat.with", id);
      } catch {
        // Sin almacenamiento se entra en la lista normal.
      }
      router.push("/chat");
    },
    [router],
  );

  const refresh = useCallback(() => {
    void loadCircle().then(setCircle, () => {
      /* Un fallo al refrescar DESPUÉS de una acción que sí ha funcionado
         no se enseña: lo que alguien acaba de hacer —aceptar, quitar—
         ocurrió, y lo único que falló fue volver a leer la lista. */
    });
  }, []);

  /**
   * Quién tiene una acción en marcha.
   *
   * Son DOS cosas y por eso hay dos: el `Set` del `ref` es el que
   * decide, y el del estado es el que se pinta. Si la comprobación
   * usara el estado, dos clics seguidos llegarían los dos con la misma
   * copia viejo —React todavía no ha repintado— y los dos pasarían el
   * `if`, mandando dos solicitudes y acabando con dos filas movidas. El
   * `ref` se escribe en el acto, así que el segundo clic ve que ya hay
   * una en marcha.
   */
  const inflight = useRef<Set<string>>(new Set());
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());

  const run = useCallback(
    async (id: string, action: () => Promise<unknown>) => {
      if (inflight.current.has(id)) return;

      inflight.current.add(id);
      setBusy(new Set(inflight.current));
      setProblem(null);

      try {
        await action();
        refresh();
      } catch (error) {
        setProblem(messageOf(error));
      } finally {
        inflight.current.delete(id);
        setBusy(new Set(inflight.current));
      }
    },
    [refresh],
  );

  /* Un piloto no puede buscarse a sí mismo —el backend lo rechaza con
     un 400, pero la fila no tiene por qué llegar a ofrecerlo—. Y solo
     hay filas cuando la búsqueda ha DICHO que sí: de un fallo o de una
     ruta que no existe no sale ninguna, y por eso `listed` sale de
     `result.status === "ok"` y no de un `?? []` que mentiría igual. */
  const listed =
    result?.status === "ok" ? result.users.filter((pilot) => pilot.id !== me) : [];
  const friendIds = new Set((circle?.friends ?? []).map((pilot) => pilot.id));
  const incomingIds = new Set((circle?.incoming ?? []).map((pilot) => pilot.id));
  const outgoingIds = new Set((circle?.outgoing ?? []).map((pilot) => pilot.id));

  /* La relación de verdad de cada resultado, y no un «ya lo tienes»
     para todo: un amigo se abre, una solicitud que te han mandado se
     acepta desde aquí mismo y una que mandaste dice que está enviada. */
  const relationOf = (id: string): Relation =>
    friendIds.has(id)
      ? "friend"
      : incomingIds.has(id)
        ? "incoming"
        : outgoingIds.has(id)
          ? "outgoing"
          : "none";

  const requests = circle ? circle.incoming.length + circle.outgoing.length : 0;

  /* Mientras se busca, la búsqueda ocupa el panel entero: las pestañas
     siguen arriba, pero lo que se ve debajo es lo que se ha pedido. */
  const showingSearch = query.length > 0;

  return (
    <>
      {/* ── cabecera: dos pestañas y nada más ──────────────────
          Hace de título y de índice a la vez. Lo que antes eran cuatro
          rótulos —FRIENDS, CREW, REQUESTS, SENT— son aquí dos
          pestañas con su cuenta. */}
      <header className="flex items-stretch gap-1 border-b border-vector-line px-4 sm:px-5">
        {back}
        <div role="tablist" aria-label={t("chat.friendsAria")} className="flex items-stretch gap-5">
          <Tab
            active={tab === "friends"}
            onClick={() => setTab("friends")}
            label={t("chat.friends")}
            count={circle?.friends.length ?? null}
          />
          <Tab
            active={tab === "requests"}
            onClick={() => setTab("requests")}
            label={t("friends.requests")}
            count={circle ? requests : null}
            hot={(circle?.incoming.length ?? 0) > 0}
          />
        </div>
      </header>

      <div className="friends-view min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
        {problem && (
          <p
            role="alert"
            className="hud mb-4 border border-alert/50 bg-alert/10 px-3 py-2.5 text-alert-soft"
          >
            {tm(problem)}
          </p>
        )}

        {/* ── el buscador: siempre arriba, sin rótulo encima ──── */}
        <label className="sr-only" htmlFor="friend-search">
          {t("friends.addByNameAria")}
        </label>
        <div className="relative">
          <UserPlus
            size={15}
            strokeWidth={2}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-vector-off"
          />
          <input
            id="friend-search"
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={t("friends.searchPlaceholder")}
            autoComplete="off"
            spellCheck={false}
            maxLength={MAX_CHARS}
            aria-busy={searching}
            className="pixel-case w-full border border-vector-line bg-transparent py-2.5 pr-3 pl-9 text-vector normal-case outline-none placeholder:text-vector-off focus:border-neon/60"
          />
        </div>

        {showingSearch ? (
          <div aria-live="polite">
            {query.length < MIN_CHARS && <Note>{t("api.typeAtLeast", { n: MIN_CHARS }).toUpperCase()}</Note>}
            {searching && <Note>{t("friends.searching")}</Note>}
            {!searching && result?.status === "missing" && (
              <Note alert>{t("friends.noRoute")}</Note>
            )}
            {!searching && result?.status === "failed" && (
              <p
                role="alert"
                className="hud mt-3 flex items-baseline justify-between gap-3 text-[0.625rem] text-alert"
              >
                <span>{tm(result.message).toUpperCase()}</span>
                <button
                  type="button"
                  onClick={() => setRetries((n) => n + 1)}
                  className="shrink-0 underline underline-offset-2 hover:text-vector"
                >
                  {t("game.retry")}
                </button>
              </p>
            )}
            {!searching && result?.status === "ok" && listed.length === 0 && (
              <Note>{t("chat.nobodyName")}</Note>
            )}
            {!searching && listed.length > 0 && (
              <ul className="mt-2 divide-y divide-vector-line">
                {listed.map((pilot) => {
                  const relation = relationOf(pilot.id);
                  return (
                    <ResultRow
                      key={pilot.id}
                      pilot={pilot}
                      relation={relation}
                      busy={busy.has(pilot.id)}
                      onAdd={() => run(pilot.id, () => askToBeFriends(pilot.id))}
                      onAccept={() => run(pilot.id, () => acceptRequest(pilot.id))}
                      onDecline={() => run(pilot.id, () => endFriendship(pilot.id))}
                      onCancel={() => run(pilot.id, () => endFriendship(pilot.id))}
                      onRemove={() => run(pilot.id, () => endFriendship(pilot.id))}
                      onChat={() => openChat(pilot.id)}
                    />
                  );
                })}
              </ul>
            )}
          </div>
        ) : circle === null ? (
          <ul aria-busy="true" className="mt-2">
            {[0, 1, 2].map((row) => (
              <li key={row} className="flex items-center gap-3 py-3">
                <span className="block size-[38px] shrink-0 bg-vector-line" />
                <span className="flex-1 space-y-2">
                  <span className="block h-2 w-28 bg-vector-line" />
                  <span className="block h-2 w-16 bg-vector-line" />
                </span>
              </li>
            ))}
          </ul>
        ) : tab === "friends" ? (
          circle.friends.length === 0 ? (
            <Empty>{t("friends.searchHint")}</Empty>
          ) : (
            <ul className="mt-2 divide-y divide-vector-line">
              {circle.friends.map((pilot) => (
                <ResultRow
                  key={pilot.id}
                  pilot={pilot}
                  relation="friend"
                  busy={busy.has(pilot.id)}
                  onRemove={() => run(pilot.id, () => endFriendship(pilot.id))}
                  onChat={() => openChat(pilot.id)}
                />
              ))}
            </ul>
          )
        ) : requests === 0 ? (
          <Empty>{t("friends.noRequests")}</Empty>
        ) : (
          /* Recibidas y enviadas en la misma lista: las que piden algo
             de ti van primero, y cada fila ya dice cuál es cuál. */
          <ul className="mt-2 divide-y divide-vector-line">
            {circle.incoming.map((pilot) => (
              <ResultRow
                key={pilot.id}
                pilot={pilot}
                relation="incoming"
                busy={busy.has(pilot.id)}
                onAccept={() => run(pilot.id, () => acceptRequest(pilot.id))}
                onDecline={() => run(pilot.id, () => endFriendship(pilot.id))}
              />
            ))}
            {circle.outgoing.map((pilot) => (
              <ResultRow
                key={pilot.id}
                pilot={pilot}
                relation="outgoing"
                busy={busy.has(pilot.id)}
                onCancel={() => run(pilot.id, () => endFriendship(pilot.id))}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** Una pestaña de la cabecera, con su cuenta al lado. */
function Tab({
  active,
  onClick,
  label,
  count,
  hot = false,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number | null;
  hot?: boolean;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`hud -mb-px flex cursor-pointer items-center gap-2 border-b-2 py-3.5 transition-colors ${
        active
          ? "border-neon text-vector"
          : "border-transparent text-vector-mid hover:text-vector-dim"
      }`}
    >
      {label}
      {count !== null && count > 0 && (
        <span className={`tabular-nums ${hot ? "glow-text" : "text-vector-mid"}`}>{count}</span>
      )}
    </button>
  );
}

/** Una línea de estado debajo del buscador. */
function Note({ children, alert = false }: { children: React.ReactNode; alert?: boolean }) {
  return (
    <p className={`hud mt-3 text-[0.625rem] ${alert ? "text-alert" : "text-vector-mid"}`}>
      {children}
    </p>
  );
}

/** El hueco de una pestaña vacía: una frase y nada más. */
function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="pixel-case mt-8 text-center font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
      {children}
    </p>
  );
}

/* ══ UNA FILA ════════════════════════════════════════════════ */

type Relation = "none" | "incoming" | "outgoing" | "friend";

/** El rótulo de cada estado. Los vacíos no se pintan. */
const RELATION_LABEL: Record<Relation, DictKey | null> = {
  none: null,
  incoming: "friends.wantsToBeFriends",
  outgoing: "friends.requestSent",
  friend: null,
};

/* Todos los botones de una fila miden lo mismo de alto (36 px), lleven
   texto o solo icono: si no, el de icono parece más bajito que el de
   al lado. Los de solo icono son cuadrados de ese mismo alto. */
const rowButton = "hud inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 border ";

const quietLook =
  "border-vector-line text-vector-dim transition-colors hover:border-alert/60 hover:text-alert " +
  "disabled:cursor-not-allowed disabled:border-vector-line disabled:text-vector-off";

const quietButton = `${rowButton}px-3 ${quietLook}`;

/* Lo mismo en cuadrado, para los botones que solo llevan icono. */
const quietIcon = `${rowButton}w-9 ${quietLook}`;

/* En el móvil el texto se esconde y el botón se queda cuadrado. */
const iconOnPhone = "max-sm:w-9 max-sm:px-0";

const primaryButton =
  rowButton +
  "px-3 border-neon text-neon transition-colors hover:bg-neon hover:text-void " +
  "disabled:cursor-not-allowed disabled:border-vector-line disabled:text-vector-off";

function ResultRow({
  pilot,
  relation,
  busy,
  onAdd,
  onAccept,
  onDecline,
  onCancel,
  onRemove,
  onChat,
}: {
  pilot: Pilot;
  relation: Relation;
  busy: boolean;
  onAdd?: () => void;
  onAccept?: () => void;
  onDecline?: () => void;
  onCancel?: () => void;
  onRemove?: () => void;
  onChat?: () => void;
}) {
  const { t } = useLanguage();
  /* La presencia se pregunta AHORA, con la lista entera de quien tiene
     el chat abierto, y no se guarda de antes: esta fila se pinta una vez
     y se queda pintada, y si el veredicto viniera ya calculado del
     backend —o de esta misma lista, como hacía— un piloto que abre la
     pestaña a los pocos segundos seguiría OFFLINE y uno que la cierra
     seguiría ONLINE hasta que alguien recargue. La regla es de
     `lib/presence.ts`, compartida con el chat y con el widget, y el
     `usePresence` es lo que repinta la fila en cuanto alguien se mueve. */
  const presenceNow = usePresence();
  const presence = presenceOf(pilot, presenceNow);

  /* El estado va primero y la relación después, porque si la línea se
     corta en una pantalla estrecha lo que tiene que quedar a la vista
     es si el piloto está por aquí, que es lo que se ha venido a mirar.
     Y sin relación que poner —una fila de búsqueda— no queda ningún
     separador colgado: dice «ONLINE», no «· ONLINE». */
  const relationLabel = RELATION_LABEL[relation];
  const labels = [t(PRESENCE_LABEL[presence]), relationLabel ? t(relationLabel) : ""]
    .filter((label) => label.length > 0)
    .join(" · ");

  return (
    <li className="flex items-center gap-3 py-3">
      {/* El punto va encima del marco y no dentro: `PilotMark` no sabe
          nada de presencia, y envolverlo es lo que permite añadirle el
          estado sin tocar el avatar del resto de pantallas. */}
      <div className="relative shrink-0">
        <PilotMark avatar={pilot.avatar} avatarUrl={pilot.avatarUrl} hue={pilot.hue} size={38} />
        <PresenceDot presence={presence} />
      </div>

      <div className="min-w-0 flex-1">
        <p className="pixel-case truncate text-vector">{pilot.name}</p>
        {labels && (
          <p className="hud mt-0.5 truncate text-[0.625rem] text-vector-mid">{labels}</p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {relation === "none" && (
          <button
            type="button"
            onClick={onAdd}
            disabled={busy}
            className={primaryButton}
          >
            <UserPlus size={15} strokeWidth={2} aria-hidden />
            {t("friends.add")}
          </button>
        )}

        {relation === "incoming" && (
          <>
            {/* En el móvil el texto no cabe al lado del nombre: queda
                el icono, y el nombre se lee entero. */}
            <button
              type="button"
              onClick={onAccept}
              disabled={busy}
              aria-label={t("friends.acceptAria", { name: pilot.name })}
              className={`${primaryButton} ${iconOnPhone}`}
            >
              <Check size={15} strokeWidth={2.5} aria-hidden />
              <span className="max-sm:hidden">{t("friends.accept")}</span>
            </button>
            <button
              type="button"
              onClick={onDecline}
              disabled={busy}
              className={quietIcon}
              aria-label={t("friends.declineAria", { name: pilot.name })}
            >
              <X size={15} strokeWidth={2} aria-hidden />
            </button>
          </>
        )}

        {relation === "outgoing" && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label={t("friends.cancelAria", { name: pilot.name })}
            className={`${quietButton} ${iconOnPhone}`}
          >
            <X size={15} strokeWidth={2} aria-hidden className="sm:hidden" />
            <span className="max-sm:hidden">{t("race.cancel")}</span>
          </button>
        )}

        {relation === "friend" && (
          <>
            {/* El botón al chat es lo que hace útil tener amigos: sin
                él la pantalla solo serviría para gestionarlos. Es un
                botón y no un enlace porque el id viaja en el
                sessionStorage (URL limpia, sin `?with=`): el precio
                es que el «abrir en otra pestaña» del menú contextual
                ya no vale aquí, y navega en esta misma pestaña. */}
            <button
              type="button"
              onClick={onChat}
              aria-label={t("friends.chatWithAria", { name: pilot.name })}
              title={t("friends.chat")}
              className="hud inline-flex size-9 shrink-0 cursor-pointer items-center justify-center border border-vector-line text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
            >
              <MessageSquare size={15} strokeWidth={2} aria-hidden />
            </button>
            <button
              type="button"
              onClick={onRemove}
              disabled={busy}
              className={quietIcon}
              aria-label={t("friends.removeAria", { name: pilot.name })}
            >
              <UserX size={15} strokeWidth={2} aria-hidden />
            </button>
          </>
        )}
      </div>
    </li>
  );
}

/*
 * El texto del fallo es el que puso la ruta de `/api/*`, y esas rutas
 * escriben para la pantalla: por eso aquí no se mira el status ni se
 * traduce nada. `fail` de `bridge.ts` ya hizo esa traducción una vez, en
 * el único sitio donde se podía hacer bien.
 */
function messageOf(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : translateMessage("Something went wrong", currentLocale());
}

/** El idioma que lleva ahora la página (el provider lo mantiene en `<html lang>`). */
function currentLocale() {
  const lang = typeof document !== "undefined" ? document.documentElement.lang : "";
  return lang in DICTIONARIES ? (lang as keyof typeof DICTIONARIES) : "es";
}
