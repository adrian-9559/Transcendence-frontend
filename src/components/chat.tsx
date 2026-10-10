"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, MessageSquare, Send, Users } from "lucide-react";
import { PilotMark } from "@/components/pilot-mark";
import {
  listConversations,
  listMessages,
  markConversationRead,
  sendMessage,
  type Conversation,
  type Message,
} from "@/lib/chat";
import { useAuth } from "@/components/auth-provider";

/**
 * El chat: la lista de conversaciones a un lado, el hilo al otro.
 *
 * Todo el estado vive aquí dentro. No hay base de datos detrás, no hay
 * WebSocket y recargar pierde lo que se había escrito: es una pantalla
 * dibujada con los tipos que tendrá cuando sí lo haya, para poder
 * diseñarla entera —los estados de carga y de vacío, un hilo sin
 * mensajes, la lista sin ninguna conversación— sin estar esperando al
 * backend. La costura por la que luego entrará la red es `lib/chat.ts`;
 * este archivo solo pregunta.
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

export function Chat() {
  const { user } = useAuth();
  const me = user?.id ?? null;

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
  const [draft, setDraft] = useState("");

  /* Qué panel se ve en una pantalla estrecha. `true` en cuanto se elige
     una conversación, y no antes: entrar al chat enseña la lista, que es
     lo único que se puede elegir sin haber abierto nada. En pantalla
     ancha los dos paneles están siempre y esto no se lee —el CSS lo
     ignora por encima del breakpoint—, así que es un estado que solo
     existe en el móvil y que en el escritorio no cuesta nada. */
  const [threadOnly, setThreadOnly] = useState(false);

  const openId = chosenId ?? conversations?.[0]?.id ?? null;
  const open = conversations?.find((c) => c.id === openId) ?? null;
  const messages = openId ? (threads[openId] ?? null) : null;

  /* Que un hilo esté cargando es exactamente «lo he pedido y todavía no
     me ha llegado». Guardarlo en un estado aparte sería guardarlo dos
     veces y quedar peor: un hilo vacío del que aún no se sabe si lo
     está se pintaría como un hilo sin mensajes, y esa es la confusión
     más cara que puede tener esta pantalla. */
  const loading = openId !== null && threads[openId] === undefined;

  /* ── la lista ─────────────────────────────────────────────
     Una sola vez al montar. El flag `live` es el del repo: dos
     navegaciones seguidas pueden devolver las respuestas en desorden y
     quedarse con la más antigua dejaría la lista mintiendo. */
  useEffect(() => {
    let live = true;

    void listConversations().then((list) => {
      if (live) setConversations(list);
    });

    return () => {
      live = false;
    };
  }, []);

  /* ── el hilo abierto ─────────────────────────────────────────
     El `threads` en las dependencias es lo que corta el bucle: en
     cuanto el hilo llega, `threads[openId]` deja de ser `undefined`,
     la condición se hace falsa y el efecto no vuelve a pedirlo. */
  useEffect(() => {
    if (!openId || threads[openId] !== undefined) return;

    let live = true;

    void listMessages(openId).then((list) => {
      if (!live) return;

      setThreads((all) => ({ ...all, [openId]: list }));
    });

    return () => {
      live = false;
    };
  }, [openId, threads]);

  /* Abrir marca como leída. El contador que se PINTA no se guarda: lo
     que hay en la conversación abierta es cero por definición, y se
     calcula al pintar. Aquí lo único que hay que hacer es avisar al
     store, que es un sistema externo —justo para lo que existe un
     efecto—. */
  useEffect(() => {
    if (!openId) return;

    void markConversationRead(openId);
  }, [openId]);

  /* ── mandar ─────────────────────────────────────────────────
     Dos pasos y en este orden: el mensaje entra ya en pantalla con
     `pending`, y luego se cambia por el que confirma el servidor. Si
     se esperase a la respuesta, escribir se sentiría como enviar
     un fax —y en una red lenta, como colgado. */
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

    void sendMessage(openId, body).then((confirmed) => {
      setThreads((all) => ({
        ...all,
        [openId]: (all[openId] ?? []).map((m) =>
          m.id === optimistic.id ? confirmed : m,
        ),
      }));
    });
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
    "hud w-full resize-none bg-transparent px-3 py-2.5 text-[0.8125rem] " +
    "leading-relaxed tracking-normal text-vector normal-case outline-none " +
    "placeholder:text-vector-off";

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
              <p className="hud text-[0.8125rem] font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
                When a friend writes to you, the conversation shows up here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-vector-line">
              {conversations.map((conversation) => {
                const active = conversation.id === openId;
                const last = conversation.lastMessage;
                /* Lo que está abierto no tiene no leídos, sin
                   necesidad de acordarse de bajarlos. El `store` ya se
                   ha avisado; esto es solo lo que se ve. */
                const unread = active ? 0 : conversation.unread;

                return (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => {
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
                              unread > 0 ? "text-vector" : "text-vector-dim"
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

                          {unread > 0 && (
                            <span className="glow-text hud ml-auto shrink-0 text-[0.625rem] tabular-nums">
                              {String(unread).padStart(2, "0")}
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
                  {open.peer.presence === "online" && (
                    <span className="glow-text">ONLINE</span>
                  )}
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
                  <p className="hud text-[0.8125rem] font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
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
                                message.state === "pending" ? "text-vector-mid" : "text-vector-off"
                              }`}
                            >
                              {stamp(message.sentAt)}
                              {message.state === "pending" && " · SENDING"}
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
              <label className="sr-only" htmlFor="chat-draft">
                Message
              </label>
              <textarea
                id="chat-draft"
                rows={1}
                value={draft}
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
                className={`${composerClass} max-h-32 min-h-[2.75rem] flex-1 border border-vector-line focus:border-neon/60`}
              />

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
