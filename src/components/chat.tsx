"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MessageSquare, Send, Users } from "lucide-react";
import { PilotMark } from "@/components/pilot-mark";
import {
  listConversations,
  listMessages,
  listenChat,
  listenStatus,
  mergeThread,
  sendMessage,
  MESSAGE_LIMIT,
  type Conversation,
  type Message,
  type SocketStatus,
} from "@/lib/chat";
import { useAuth } from "@/components/auth-provider";

/**
 * El chat: la lista de conversaciones a un lado, el hilo al otro.
 *
 * Todo el estado vive aquí dentro. Lo que llega por red entra por las
 * cuatro funciones de `lib/chat.ts` —que son las mismas de cuando esto
 * era de mentira— y lo que llega en vivo, por el WebSocket. Lo que
 * este archivo NO hace es normalizar, ordenar ni decidir de dónde sale
 * un mensaje: eso es de la capa de abajo, y el motivo de que siga
 * siendo así es que se pueda cambiar de sitio sin mover ni un JSX.
 *
 * ── POR QUÉ ES TODO CLIENTE ───────────────────────────────────
 * Porque la página es privada y ya pasa por `requireUser` en el
 * servidor: lo que llega aquí es una sesión confirmada. Pedir la lista
 * desde el servidor y pasarla por props sería pedir lo mismo por otra
 * vía, con una diferencia —el servidor la pediría en cada render, y
 * esta lista cambia cada vez que mandas un mensaje—.
 */

/* ── las horas ───────────────────────────────────────────────
   `Intl` y no `toLocaleTimeString` en la plantilla: el formateador
   se construye una vez y se reutiliza. Construirlo por mensaje en un
   hilo de doscientos es trabajo tirado —y con `Intl` el coste de
   construir uno es de orden de milisegundos—, y aquí la columna de
   horas es exactamente el sitio donde se nota. */
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

const day = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
});

/** Medianoche de hoy, en milisegundos. El origen de «¿es de hoy?». */
function today(): number {
  return new Date().setHours(0, 0, 0, 0);
}

/** `hh:mm`. En la lista, el día en vez de la hora si ya no es de hoy. */
function stamp(at: number, brief = false): string {
  if (!at) return "";

  return at >= today() || !brief
    ? clock.format(at)
    : day.format(at).toUpperCase();
}

/** La línea que separa un día de otro dentro del hilo. */
function dayLine(at: number): string {
  const start = new Date(at).setHours(0, 0, 0, 0);
  const diff = Math.round((today() - start) / 86_400_000);

  if (diff <= 0) return "HOY";
  if (diff === 1) return "AYER";

  return day.format(at).toUpperCase();
}

/* ══ ESTILOS ═════════════════════════════════════════════════
   Los tres bloques son clases suyas en vez de utilidades de
   Tailwind. Dos motivos, y los dos importan: el hilo tiene que
   poder cortar sus mensajes por arriba —`min-h-0` en el padre y
   `overflow-y-auto` en él— sin que eso dependa de que el padre
   siga siendo flex, que es una cadena frágil; y la lista de
   conversaciones lleva un estado activo y uno de no leídos que
   se escriben en varios sitios a la vez. */
const listClass =
  "hud w-full cursor-pointer px-4 py-3 text-left transition-colors " +
  "border-l-2 border-transparent hover:bg-neon/5 focus-visible:bg-neon/5";

/**
 * Lo que dice el indicador de conexión.
 *
 * Tres estados porque hay tres cosas que se pueden estar mal y se
 * distinguen por lo que se puede hacer: conectando no se puede hacer
 * nada todavía, abierto se puede escribir, y cerrado con reconexión
 * significaba algo distinto a cerrado de verdad —token caducado— y
 * por eso el rótulo del último es «RECONNECTING», no «OFFLINE».
 */
const STATUS_LABEL: Record<SocketStatus, string> = {
  connecting: "CONNECTING",
  open: "LINK ESTABLISHED",
  closed: "RECONNECTING",
};

export function Chat() {
  const { user } = useAuth();
  const me = user?.id ?? null;

  /* El `?with=<id>` con el que se llega desde la pantalla de amigos.
     Se lee UNA vez, al montar, y solo si es de alguien que está en la
     lista: un id escrito a mano en la URL que no sea un amigo no abre
     nada, y ese es el mismo comportamiento que tiene la ruta del
     backend —404 si no sois amigos— sin haber gastado una petición. */
  const params = useSearchParams();
  const wanted = params.get("with");

  /* `null` mientras no hay respuesta. Distinto de `[]`: una lista vacía
     es «no tienes conversaciones» y esto es «todavía no lo sé». La
     diferencia es la que separa un chat vacío de un chat que carga. */
  const [conversations, setConversations] = useState<Conversation[] | null>(null);

  /* La conversación ELEGIDA, que puede no ser ninguna. El hilo que se
     pinta sale de aquí y, mientras no haya ninguna elegida, de la
     primera de la lista: se derivan las dos y no se guarda ninguna.
     Abrir la primera al entrar es lo que hace un chat de verdad, y
     hacerlo con un `setState` dentro de un efecto cuesta un render
     entero de cascada cada vez que se entra en la página. */
  const [chosenId, setChosenId] = useState<string | null>(null);

  /* Los hilos ya leídos, por id. No se tira el de una conversación al
     saltarla: volver atrás es de las cosas que más se hace, y volver a
     pedir lo que ya está en memoria es trabajo por nada. */
  const [threads, setThreads] = useState<Record<string, Message[]>>({});

  /**
   * Qué hilos se han PEDIDO, que no es lo mismo que qué hilos hay.
   *
   * Son dos estados porque antes eran uno, y estaba mal. Un mensaje que
   * llega por el socket crea su entrada en `threads` aunque ese hilo no
   * se haya abierto nunca —si no, el contador de no leídos no tendría
   * de dónde contar— y con un solo estado eso se confundía con «ya está
   * cargado»: al abrir esa conversación, la comprobación veía una
   * entrada y no pedía nada, y el hilo se pintaba con **un solo
   * mensaje** en vez de con la conversación entera.
   *
   * Ahora `threads` dice qué hay y `loaded` dice qué está en su sitio.
   */
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set());
  const [draft, setDraft] = useState("");

  /**
   * Hasta dónde se ha leído cada hilo, en ms. De ahí sale el contador
   * de no leídos y no de un `setState` por mensaje: lo que se quiere
   * saber es «cuántos de los que hay en pantalla no había visto la
   * última vez que miré», y eso es una comparación, no una suma.
   *
   * Se escribe en DOS sitios y ninguno es el cuerpo de un efecto: cuando
   * el hilo termina de llegar y cuando se pulsa en la lista. Eso importa
   * porque el primer hilo se abre solo —sin que nadie pulse nada— y
   * ponerlo a cero en un efecto dispararía un render en cascada en cada
   * entrada a la página; aquí no hay ningún efecto que lo ponga y aun
   * así la primera conversación sale con su contador a cero, porque su
   * `readAt` no existe y por eso cuenta cero.
   */
  const [readAt, setReadAt] = useState<Record<string, number>>({});

  /* El estado del socket, para el rótulo de la cabecera. No decide
     nada: se puede escribir mientras conecta y el mensaje sale solo
     cuando se abre. Decir «no puedes escribir» mientras se conecta
     sería un estado que la propia reconexión crea. */
  const [status, setStatus] = useState<SocketStatus>("connecting");

  /* Qué panel se ve en una pantalla estrecha. `true` en cuanto se elige
     una conversación, y no antes: entrar al chat enseña la lista, que es
     lo único que se puede elegir sin haber abierto nada. En pantalla
     ancha los dos paneles están siempre y esto no se lee —el CSS lo
     ignora por encima del breakpoint—, así que es un estado que solo
     existe en el móvil y que en el escritorio no cuesta nada.

     El valor inicial sí mira el `?with=`: si se llega desde un amigo
     concreto, en un móvil lo que se quiere ver es SU hilo, no la lista
     con su nombre en una posición que puede no ser la primera. */
  const [threadOnly, setThreadOnly] = useState(() => wanted !== null);

  /* ── el hilo que se ha pedido al entrar ───────────────────────
     No hay ningún efecto aquí y esa es la decisión: el hilo pedido se
     RESUELVE, no se guarda. Derivar es lo correcto porque el `?with=`
     es de una sola vez —llegas desde la pantalla de amigos y ya no
     tiene sentido— y guardarlo en un estado necesitaría un efecto que
     lopusiera al llegar la lista, y ese efecto repinta una segunda vez
     con un hilo que se abre solo.

     Y si el `?with=` no está en la lista —un id escrito a mano, o
     alguien que dejó de ser amigo entre medias— la condición es falsa
     y se cae al primer hilo de siempre, sin haber gastado una
     petición. Es el mismo 404 que diría el backend, pero sin la ida y
     vuelta. */
  const wantedOpen =
    wanted !== null && conversations?.some((conversation) => conversation.id === wanted)
      ? wanted
      : null;

  const openId = chosenId ?? wantedOpen ?? conversations?.[0]?.id ?? null;
  const open = conversations?.find((c) => c.id === openId) ?? null;
  const messages = openId ? (threads[openId] ?? null) : null;

  /* Que un hilo esté cargando es exactamente «lo he pedido y todavía no
     me ha llegado». Guardarlo en un estado aparte sería guardarlo dos
     veces y quedar peor: un hilo vacío del que aún no se sabe si lo
     está se pintaría como un hilo sin mensajes, y esa es la confusión
     más cara que puede tener esta pantalla. */
  const loading = openId !== null && !loaded.has(openId);

  /**
   * Los no leídos de una conversación, contados desde el hilo.
   *
   * El backend no guarda acuses de lectura —`CHAT.md` §1 los deja fuera
   * de alcance a propósito—, así que esto no puede ser un dato del
   * servidor: es una comparación entre lo que hay en pantalla y la
   * última vez que se miró. Y se pierde al recargar, que es la
   * respuesta honesta: un contador que sobrevive a la recarga está
   * contando mensajes que ya se han vuelto a leer al abrir el hilo.
   *
   * Cuenta solo lo que escribió la otra persona. Los mensajes propios se
   * escribieron y se vieron en el momento de escribirlos, así que
   * sumarlos sería un contador que sube solo.
   */
  const unreadIn = (id: string): number => {
    if (id === openId) return 0;

    const since = readAt[id] ?? 0;

    return (threads[id] ?? []).filter(
      (message) => message.author !== me && message.sentAt > since,
    ).length;
  };

  /* ── la lista ─────────────────────────────────────────────
     Una sola vez al montar. El flag `live` es el del repo: dos
     navegaciones seguidas pueden devolver las respuestas en desorden y
     quedarse con la más antigua dejaría la lista mintiendo. */
  useEffect(() => {
    let live = true;

    void listConversations().then(
      (list) => {
        if (live) setConversations(list);
      },
      () => {
        /* Un fallo al pintar la lista se enseña como lista vacía: el
           chat no tiene estado de error propio porque la única cosa
           que se puede hacer con él es volver a entrar, y recargar es
           lo que hace cualquiera. Lo que no se puede es dejar la
           pantalla en «cargando» para siempre, que es lo que pasa si
           el fallo se guarda en un estado que nadie mira. */
        if (live) setConversations([]);
      },
    );

    return () => {
      live = false;
    };
  }, []);

  /* ── el hilo abierto ─────────────────────────────────────────
     La condición mira `loaded` y no `threads`, y esa es toda la
     diferencia entre esto y la versión que estaba rota: que haya
     mensajes en memoria no significa que el hilo esté cargado, porque
     un mensaje en vivo crea la entrada por su cuenta.

     Y al llegar el historial hay que FUSIONAR, no sustituir. Ese
     mensaje en vivo también va a estar en la respuesta del servidor
     —es el mismo mensaje, guardado— y hay un caso más: el que se
     mandó optimista y que el servidor quizá no ha confirmado todavía.
     Sustituir el array entero sería tirar los dos. */
  useEffect(() => {
    if (!openId || loaded.has(openId)) return;

    let live = true;

    void listMessages(openId).then(
      (history) => {
        if (!live) return;

        /* El hilo termina de llegar: en este momento empieza a contar
           como leído. Va antes que el `setThreads` porque, si React
           agrupa los dos en un render, el contador ya tiene que ver la
           marca nueva —y sin ella, todo lo que hay justo en el hilo que
           se está abriendo contaría como no leído. */
        setReadAt((all) => ({ ...all, [openId]: Date.now() }));
        setLoaded((all) => new Set(all).add(openId));
        setThreads((all) => ({
          ...all,
          [openId]: mergeThread(history, all[openId] ?? []),
        }));
      },
      () => {
        /* Sin hilo legible —ya no sois amigos, o el backend no
           responde—. Se marca como cargado igualmente: si no, el
           efecto volvería a pedirlo en cada render. Y no se borra lo
           que hubiera: un `[]` a lo bruto dejaría sin pintar un
           mensaje que se acaba de recibir. */
        if (!live) return;

        setLoaded((all) => new Set(all).add(openId));
        setThreads((all) => (all[openId] ? all : { ...all, [openId]: [] }));
      },
    );

    return () => {
      live = false;
    };
  }, [openId, loaded]);

  /* ── el estado de la conexión ────────────────────────────────
     Se escucha aparte de los mensajes porque cambia mucho más a
     menudo —cada reconexión— y porque quien lo pinta solo necesita
     un rótulo: mezclarlo con los mensajes haría que cada reconexión
     repintara el hilo entero. */
  useEffect(() => listenStatus(setStatus), []);

  /* ── los mensajes en vivo ─────────────────────────────────────
     Un solo sitio donde entra lo que llega del socket, con dos
     caminos: al hilo abierto, que lo añade, y a la lista, que lo
     apunta. Lo que NO se hace es decidir aquí si es de un amigo o no:
     el servidor ya ha comprobado la amistad antes de entregarlo, así
     que un mensaje que llega es de alguien con quien se puede hablar.
     Volver a comprobarlo sería un segundo criterio de quién es amigo,
     y dos criterios divergen. */
  useEffect(() => {
    return listenChat((event) => {
      if (event.type === "received") {
        const { message } = event;

        setThreads((all) => {
          const current = all[message.author];

          /* Deduplicar por id: un mensaje enviado justo al recargar
             puede venir por el historial y por el socket, y sin esto
             aparecería dos veces seguidas en el hilo. */
          if (current?.some((existing) => existing.id === message.id)) return all;

          return { ...all, [message.author]: [...(current ?? []), message] };
        });

        /* La conversación puede no estar cargada todavía —es una que
           no se ha abierto— y aun así hay que subirla en la lista: es
           la señal de que hay algo nuevo, que es justo para lo que
           sirve la lista. */
        setConversations((all) => {
          if (!all) return all;

          const known = all.some((conversation) => conversation.id === message.author);

          if (!known) return all;

          return all
            .map((conversation) =>
              conversation.id === message.author
                ? { ...conversation, lastMessage: message }
                : conversation,
            )
            .sort((a, b) => (b.lastMessage?.sentAt ?? 0) - (a.lastMessage?.sentAt ?? 0));
        });

        /* Y ya está: no hay contador que sumar ni que reiniciar cuando llega
           uno. El número de no leídos se deriva de los mensajes que hay
           en el hilo, así que añadir el mensaje ES actualizarlo, y
           llevar las dos cuentas a la vez sería llevar una de más. */
      }
    });
  }, [openId]);

  /* ── mandar ─────────────────────────────────────────────────
     Dos pasos y en este orden: el mensaje entra ya en pantalla con
     `pending`, y luego se cambia por el que confirma el servidor. Si
     se esperase a la respuesta, escribir se sentiría como enviar un
     fax —y en una red lenta, como colgado.

     Y hay un tercer paso que antes no hacía falta: si el servidor
     nunca confirma, el mensaje se queda en `failed` en vez de
     esperando para siempre. Un «ENVIANDO» que no termina es peor que
     un mensaje marcado como no entregado, porque el que lo escribió
     cree que se fue. */
  const send = useCallback(() => {
    const body = draft.trim();

    if (!body || !openId) return;

    const optimistic: Message = {
      id: `local:${Date.now()}`,
      author: me ?? "me",
      text: body,
      sentAt: Date.now(),
      state: "pending",
    };

    setDraft("");
    setThreadOnly(true);
    setThreads((all) => ({
      ...all,
      [openId]: [...(all[openId] ?? []), optimistic],
    }));

    const settle = (next: Message) => {
      setThreads((all) => ({
        ...all,
        [openId]: (all[openId] ?? []).map((m) => (m.id === optimistic.id ? next : m)),
      }));
    };

    void sendMessage(openId, body).then(
      ({ id, sentAt }) => {
        /* El id del servidor sustituye al local aunque la hora venga
           a cero: un `Date.parse` que falla es raro, pero un id
           equivocado no —es el que se busca al pintar el historial
           mañana—, así que la hora se queda solo si es válida. */
        settle({ ...optimistic, id, sentAt: sentAt || optimistic.sentAt });
      },
      () => settle({ ...optimistic, state: "failed" }),
    );
  }, [draft, openId, me]);

  /* ── el hilo se queda pegado al final al escribir ────────────
     Solo si quien manda ya estaba abajo. Si está leyendo historia y
     de pronto le rugen los oídos al final, es un fallo tan visible
     como no haber desplazado nunca. El margen es de un poco más de
     una línea: por debajo de eso, quien escribe ya estaba al final
     y cualquier píxel cuenta. */
  const scroller = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;

    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    if (nearBottom) box.scrollTop = box.scrollHeight;
  }, [messages]);

  /* ── enviar con Enter ─────────────────────────────────────────
     Y con Shift+Enter, un salto de línea. En un táctil el Enter del
     teclado tiene que ser un salto: quien escribe con el pulgar lo
     espera así, y sin esta distinción no hay forma de escribir más de
     una línea sin levantar el dedo al botón. De ahí el `matchMedia`. */
  const coarse = useRef(false);

  useEffect(() => {
    coarse.current = window.matchMedia("(hover: none)").matches;
  }, []);

  const composerClass =
    "hud pixel-type w-full resize-none bg-transparent px-3 py-2.5 text-[0.8125rem] " +
    "leading-relaxed tracking-normal text-vector normal-case outline-none " +
    "placeholder:text-vector-off";

  /* El contador del compositor. `trim()` y no `length` a propósito: lo
     que manda es el texto ya recortado, que es el que se envía, y un
     campo lleno de espacios no está «lleno» aunque tenga 900. */
  const written = draft.trim().length;
  const remaining = MESSAGE_LIMIT - written;

  /* Dos umbrales y no uno: a 200 de margen el número entra para
     avisar, y al llegar al tope se pone en rojo porque ya no es un
     aviso sino que el texto NO SE HA ESCRITO. Sin esa diferencia, el
     aviso llega tarde —justo cuando ya no queda nada por decir—. */
  const nearing = remaining <= 200;
  const atLimit = remaining <= 0;

  return (
    <div
      className="chat-shell wire flex flex-col overflow-hidden lg:flex-row"
      data-pane={threadOnly ? "thread" : "list"}
      style={{ height: "min(72svh, 44rem)" }}
    >
      {/* ── la lista ────────────────────────────────────────── */}
      <aside
        className="flex min-h-0 w-full shrink-0 flex-col border-b border-vector-line lg:w-80 lg:border-r lg:border-b-0"
        aria-label="Conversations"
      >
        <div className="flex items-baseline justify-between border-b border-vector-line px-4 py-3">
          <h2 className="hud text-vector">CONVERSATIONS</h2>
          <span className="hud text-vector-mid">
            {conversations ? String(conversations.length).padStart(2, "0") : "··"}
          </span>
        </div>

        {/* Sin `aria-live` aquí a propósito: la lista se anuncia entera
            cuando llega —seis filas de golpe mientras el esqueleto se
            cambia por los botones— y lo que de verdad hay que oír es lo
            que pasa en el hilo. Lo que llega de la red ya se anuncia
            solo, y lo que llega de un clic ya lo has pedido tú. */}
        <div className="chat-list min-h-0 flex-1 overflow-y-auto">
          {conversations === null ? (
            <ul aria-busy="true">
              {[0, 1, 2, 3].map((row) => (
                <li key={row} className="flex items-center gap-3 px-4 py-3">
                  <span className="pilot-mark-skeleton" />
                  <span className="flex-1 space-y-2">
                    <span className="chat-line-skeleton w-24" />
                    <span className="chat-line-skeleton w-40" />
                  </span>
                </li>
              ))}
            </ul>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <MessageSquare size={28} className="text-vector-off" aria-hidden />
              <p className="hud text-vector-dim">NO CONVERSATIONS YET</p>
              <p className="hud pixel-type text-[0.8125rem] font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
                The chat is between friends. Add one from the friends screen and the
                conversation shows up here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-vector-line">
              {conversations.map((conversation) => {
                const active = conversation.id === openId;
                const last = conversation.lastMessage;
                /* Lo que está abierto no tiene no leídos, sin
                   necesidad de acordarse de bajarlos. El contador ya se
                   ha puesto a cero al abrir; esto es solo lo que se ve. */
                const pending = active ? 0 : unreadIn(conversation.id);

                return (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => {
                        /* Volver a mirar un hilo es leerlo. El hilo se
                           carga en el efecto de arriba si no lo hay; si ya
                           está en memoria no se recarga, así que es aquí
                           donde su contador vuelve a cero. */
                        setReadAt((all) => ({ ...all, [conversation.id]: Date.now() }));
                        setChosenId(conversation.id);
                        setThreadOnly(true);
                      }}
                      aria-current={active ? "true" : undefined}
                      className={`${listClass} flex items-center gap-3 ${
                        active ? "border-l-neon bg-neon/10" : ""
                      }`}
                    >
                      <PilotMark
                        avatar={conversation.peer.avatar}
                        hue={conversation.peer.hue}
                        size={34}
                      />

                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span
                            className={`hud truncate ${
                              pending > 0 ? "text-vector" : "text-vector-dim"
                            }`}
                          >
                            {conversation.peer.name}
                          </span>
                          <span className="hud shrink-0 text-[0.625rem] text-vector-mid">
                            {last ? stamp(last.sentAt, true) : ""}
                          </span>
                        </span>

                        <span className="mt-1 flex items-center gap-2">
                          {last ? (
                            <span
                              className={`hud truncate text-[0.8125rem] font-normal normal-case tracking-normal ${
                                last.author === me ? "text-vector-mid" : "text-vector-off"
                              }`}
                            >
                              {last.author === me ? "YOU: " : ""}
                              {last.text}
                            </span>
                          ) : (
                            <span className="hud text-[0.8125rem] font-normal normal-case tracking-normal text-vector-off">
                              NO MESSAGES YET
                            </span>
                          )}

                          {pending > 0 && (
                            <span className="glow-text hud ml-auto shrink-0 text-[0.625rem] tabular-nums">
                              {String(pending).padStart(2, "0")}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* ── el hilo ─────────────────────────────────────────── */}
      <section
        className="chat-thread flex min-h-0 min-w-0 flex-1 flex-col"
        aria-label={open ? `Conversation with ${open.peer.name}` : "Conversation"}
      >
        {open ? (
          <>
            <header className="flex items-center gap-3 border-b border-vector-line px-4 py-3 sm:px-5">
              {/* La vuelta. En un teléfono el hilo ocupa el panel entero
                  —la lista se aparta en `data-pane`—, así que sin esto
                  no habría manera de volver a ella. En pantalla ancha
                  los dos paneles están a la vez y no hay a dónde volver,
                  así que el botón se esconde. */}
              <button
                type="button"
                onClick={() => setThreadOnly(false)}
                className="chat-back hud -ml-1 flex shrink-0 cursor-pointer items-center gap-1 py-1 pr-1 text-vector-dim transition-colors hover:text-neon"
                aria-label="Back to conversations"
              >
                <ArrowLeft size={16} strokeWidth={2} aria-hidden />
              </button>

              {/* Aquí sí el avatar se mueve. Es el único sitio de la
                  pantalla donde hay UNA persona y no una lista: el
                  criterio de dejar la multitud quieta es justo el que
                  aquí se invierte. */}
              <PilotMark
                avatar={open.peer.avatar}
                hue={open.peer.hue}
                size={38}
                live
              />

              <div className="min-w-0 flex-1">
                <h2 className="hud truncate text-vector">{open.peer.name}</h2>
                <p className="hud mt-0.5 text-[0.625rem] text-vector-mid">
                  {/* El estado del socket y la presencia del otro piloto
                      son dos cosas distintas y no se mezclan: el socket
                      dice si ESTA pestaña puede enviar, y la presencia
                      dice si el OTRO está por aquí. Una pantalla que los
                      juntara enseñaría «ONLINE» con el chat caído. */}
                  <span className={status === "open" ? "glow-text" : ""}>
                    {STATUS_LABEL[status]}
                  </span>
                  <span className="mx-1.5">·</span>
                  {open.peer.presence === "online" && <span className="glow-text">ONLINE</span>}
                  {open.peer.presence === "recently" && "LAST SEEN RECENTLY"}
                  {open.peer.presence === "offline" && "OFFLINE"}
                </p>
              </div>
            </header>

            <div
              ref={scroller}
              className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-5 sm:px-5"
              /* `role="log"` + `aria-live="polite"` es lo que hace que
                 un lector de pantalla diga el mensaje que acaba de
                 llegar sin que se pierda con el resto. Con `assertive`
                 se comería el texto que se está escribiendo justo
                 entonces, que es justo cuando más molesta. */
              role="log"
              aria-live="polite"
              aria-busy={loading}
            >
              {loading && messages === null ? (
                <p className="hud py-6 text-center text-vector-mid">LOADING…</p>
              ) : messages !== null && messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-4 py-10 text-center">
                  <PilotMark avatar={open.peer.avatar} hue={open.peer.hue} size={52} />
                  <p className="hud text-vector-dim">
                    NO MESSAGES WITH {open.peer.name} YET
                  </p>
                  <p className="hud pixel-type text-[0.8125rem] font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
                    Say something. The first message is the one that opens the channel.
                  </p>
                </div>
              ) : (
                <ul className="space-y-1">
                  {messages?.map((message, index) => {
                    const mine = message.author === me;
                    const previous = index > 0 ? messages[index - 1] : null;
                    const newDay =
                      !previous ||
                      dayLine(previous.sentAt) !== dayLine(message.sentAt);
                    /* Dos del mismo piloto seguidos se juntan: el segundo
                       no vuelve a escribir el nombre, y queda pegado al
                       de arriba. Un salto de día o un cambio de manos
                       rompe el grupo. */
                    const grouped = !newDay && previous?.author === message.author;

                    return (
                      <li key={message.id}>
                        {newDay && (
                          <p className="hud my-5 flex items-center gap-3 text-[0.625rem] text-vector-off">
                            <span className="h-px flex-1 bg-vector-line" />
                            {dayLine(message.sentAt)}
                            <span className="h-px flex-1 bg-vector-line" />
                          </p>
                        )}

                        <div
                          className={`flex ${mine ? "justify-end" : "justify-start"} ${
                            grouped ? "mt-0.5" : "mt-3"
                          }`}
                        >
                          <div
                            className={`max-w-[85%] border px-3 py-2 sm:max-w-[70%] ${
                              mine
                                ? "border-neon/50 bg-neon/10"
                                : "border-vector-line bg-transparent"
                            }`}
                          >
                            <p className="text-[0.875rem] leading-relaxed break-words whitespace-pre-wrap text-vector">
                              {message.text}
                            </p>
                            <p
                              className={`hud mt-1 text-right text-[0.5625rem] ${
                                message.state === "pending"
                                    ? "text-vector-mid"
                                    : message.state === "failed"
                                      ? "text-alert"
                                      : "text-vector-off"
                              }`}
                            >
                              {stamp(message.sentAt)}
                              {message.state === "pending" && " · SENDING"}
                              {message.state === "failed" && " · NOT DELIVERED"}
                            </p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <form
              className="flex items-end gap-2 border-t border-vector-line p-3 sm:p-4"
              onSubmit={(event) => {
                event.preventDefault();
                send();
              }}
            >
              <div className="relative min-w-0 flex-1">
                <label className="sr-only" htmlFor="chat-draft">
                  Message
                </label>
                <textarea
                  id="chat-draft"
                  rows={1}
                  value={draft}
                  /* El tope del backend, no un número inventado aquí. Sin
                     esto se puede escribir de más, el gateway rechaza el
                     frame con `BAD_FRAME` y el mensaje se queda en
                     pantalla como no entregado sin que nadie entienda
                     por qué. El `maxLength` corta también el pegado, que
                     es justo por donde más se pasa de largo. */
                  maxLength={MESSAGE_LIMIT}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    /* Enter manda; Shift+Enter salta. En un táctil el
                       Enter del teclado tiene que ser un salto de línea:
                       quien escribe con el pulgar lo espera así, y sin esta
                       distinción no hay forma de escribir un párrafo. */
                    if (event.key === "Enter" && !event.shiftKey && !coarse.current) {
                      event.preventDefault();
                      send();
                    }
                  }}
                  placeholder={`Message ${open.peer.name}`}
                  aria-describedby={nearing ? "chat-draft-count" : undefined}
                  className={`${composerClass} max-h-32 min-h-[2.75rem] w-full border border-vector-line focus:border-neon/60`}
                />

                {/* El contador solo aparece al acercarse. Puesto desde el
                    principio sería un número que cambia con cada tecla
                    sobre una pantalla donde no importa, y lo que
                    importa es el momento en que el campo deja de
                    escribir: sin esto, el `maxLength` parece que la
                    máquina se ha quedado sin batería. */}
                {nearing && (
                  <p
                    id="chat-draft-count"
                    className={`hud pointer-events-none absolute right-2 bottom-1.5 text-[0.5625rem] tabular-nums ${
                      atLimit ? "text-alert" : "text-vector-mid"
                    }`}
                  >
                    {draft.trim().length} / {MESSAGE_LIMIT}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={draft.trim().length === 0}
                className="hud flex h-[2.75rem] w-[2.75rem] shrink-0 cursor-pointer items-center justify-center border border-neon bg-neon text-void transition-all hover:bg-transparent hover:text-neon disabled:cursor-not-allowed disabled:border-vector-line disabled:bg-transparent disabled:text-vector-off"
                aria-label="Send message"
              >
                <Send size={16} strokeWidth={2} />
              </button>
            </form>
          </>
        ) : (
          /* Sin conversación abierta solo se llega si de verdad no hay
             ninguna. Con la lista ya cargada esto casi no se ve, y está
             para cuando se llegue —un filtro que no encuentra a nadie,
             una cuenta nueva— y no para rellenar un hueco. */
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <Users size={30} className="text-vector-off" aria-hidden />
            <p className="hud text-vector-dim">NO CONVERSATION OPEN</p>
          </div>
        )}
      </section>
    </div>
  );
}