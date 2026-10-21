"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, MessageSquare, Users, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ConversationMark } from "@/components/conversation-mark";
import { ChatIcon } from "@/components/pixel-icons";
import { listConversations, listenChat, threadIdFor, type Conversation } from "@/lib/chat";
import { stamp } from "@/lib/chat-time";

/**
 * EL WIDGET: el círculo de la esquina de abajo a la derecha.
 *
 * El botón flotante que casi todas las webs llevan ahí —el que abre el
 * chat sin quitarte de donde estabas— y que en este proyecto solo
 * aparece con la sesión abierta. Es la pieza que hace que el chat deje
 * de ser una pestaña del dock y pase a ser algo que está ahí: no hay
 * que ir a buscarlo, avisa de que ha entrado algo.
 *
 * ── POR QUÉ SOLO CON SESIÓN ───────────────────────────────────
 * Porque sin sesión no hay con quién hablar. `/chat` y `/friends` están
 * cerradas en el proxy y en su página, así que un widget sin sesión solo
 * podría ofrecer un botón que lleva a un login; y un círculo que llama
 * la atención para no tener nada que decir es exactamente el tipo de
 * ruido que este proyecto no gasta. Lo decide `isSignedIn` y no
 * `status`: esa pista es optimista —la cookie—, así que el círculo
 * aparece en el primer fotograma y no parpadea cuando llega la
 * confirmación del servidor.
 *
 * Y tampoco sale en `/chat`, donde ya está la pantalla entera: ahí el
 * widget sólo taparía el compositor con un botón que lleva a sí mismo.
 *
 * ── POR QUÉ ESCUCHA EL SOCKET TODA LA PÁGINA ──────────────────
 * Porque la insignia es lo que llama la atención, y una insignia que
 * solo se enciende con el panel abierto no avisa de nada. Abrir la
 * conexión es de lo que se encarga `chat-socket.ts`, que es un módulo
 * con UNA conexión detrás justamente para esto: sobrevive a los
 * desmontados de React, no duplica sockets —`CHAT.md` §4 lo dice— y el
 * `AuthProvider` la para en cuanto la sesión se cae. Para quien no
 * tiene sesión no hay widget —y por tanto no hay conexión—, y las dos
 * cosas se deciden en la misma pieza por eso mismo.
 *
 * ── POR QUÉ LA INSIGNIA NO SOBREVIVE A LA RECARGA ──────────────
 * Porque no hay acuses de lectura en el backend —`CHAT.md` §1 los deja
 * fuera de alcance a propósito—, así que el contador no puede ser un
 * dato del servidor: es «lo que ha llegado desde que miraste la
 * última vez». Es la misma respuesta que da el contador del chat, y por
 * el mismo motivo: recargar y ver el globo encendido por mensajes que
 * ya has vuelto a leer sería mentir.
 */

/** Sin no leídos, con la referencia quieta: `setUnread(NONE)` sobre un
    mapa que ya estaba vacío no vuelve a pintar nada. */
const NONE: ReadonlyMap<string, number> = new Map();

/** Un mensaje más para quien lo ha mandado.

    Lo que llega por el socket son mensajes, no conversaciones, así que
    la cuenta va por mensajes aunque el globo no los sume: cuatro
    seguidos de la misma persona son un 4 en la fila de ese chat y UN
    solo chat nuevo en la insignia. Mutar el mapa recibido no vale —el
    estado de React se compara por referencia—, de ahí la copia. */
function bump(seen: ReadonlyMap<string, number>, id: string): Map<string, number> {
  const next = new Map(seen);
  next.set(id, (seen.get(id) ?? 0) + 1);

  return next;
}

/** Rutas donde el widget no se monta. */
function hiddenOn(pathname: string): boolean {
  return pathname === "/chat" || pathname.startsWith("/signin");
}

/**
 * La fila de una conversación.
 *
 * Las utilidades de Tailwind en vez de una clase propia, como la lista
 * del chat: lo que cambia de una fila a otra son tres cosas —el borde
 * de lo no leído, el color del nombre y el del texto— y eso se lee
 * mejor en el sitio donde se decide.
 */
function rowClass(unread: boolean): string {
  return (
    "flex w-full cursor-pointer items-center gap-3 border-l-2 px-4 py-3 text-left " +
    "transition-colors hover:bg-neon/5 focus-visible:bg-neon/5 " +
    (unread ? "border-l-neon bg-neon/10" : "border-l-transparent")
  );
}

export function ChatWidget() {
  const { isSignedIn } = useAuth();
  const pathname = usePathname();

  if (!isSignedIn || hiddenOn(pathname)) return null;

  /* Los hooks viven en el hijo y no aquí: este returns temprano, y
     montar y desmontar el estado entero en cada navegación es
     justamente lo que se pierde —la lista cargada, para empezar—. */
  return <Orb />;
}

function Orb() {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const me = user?.id ?? null;

  /* Si el panel está abierto no se guarda un `true`, sino LA RUTA en la
     que se abrió. El widget vive en el layout, y el layout no se vuelve
     a renderizar al navegar: con un booleano, el panel seguiría abierto
     encima de la pantalla nueva. Guardando dónde se abrió, la pregunta
     «¿está abierto?» se responde sola en cada render —`open` es `false`
     en cuanto la ruta ya no es la misma—, y cerrar al navegar no
     necesita un efecto que lo haga: eso sería un `setState` dentro de un
     efecto, o sea un render de más por cada clic del dock. */
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;

  /* `null` mientras no hay respuesta, como en la lista del chat: una
     lista vacía es «no tienes conversaciones» y esto es «todavía no lo
     sé». La diferencia es la que separa un panel vacío de un panel que
     carga. */
  const [rows, setRows] = useState<Conversation[] | null>(null);

  /* Lo que ha llegado de cada chat desde la última vez que se miró la
     lista. Un mapa y no un conjunto porque lo que se cuenta son
     mensajes: cinco seguidos del mismo son un 5 en su fila, y un solo
     chat nuevo para el globo. */
  const [unread, setUnread] = useState<ReadonlyMap<string, number>>(NONE);

  /* El mismo recuento, congelado, para las filas del panel.
     Sin este segundo mapa, abrir el panel vaciaría el primero —mirar
     la lista ES ver lo que ha llegado— y el contador de cada
     conversación no podría enseñar nunca nada. Aquí lo que se congela
     es lo que había al abrir, y lo que llegue con el panel abierto se
     le suma en los dos sitios. */
  const [shown, setShown] = useState<ReadonlyMap<string, number>>(NONE);

  /* ── la lista, al abrir ──────────────────────────────────────
     No al montar. El widget está en todas las páginas y la mayoría de
     las visitas no lo abren; pedir conversaciones a cada una es una
     petición por página para una lista que casi nadie mira. */
  useEffect(() => {
    if (!open) return;

    let live = true;

    void listConversations().then(
      (list) => {
        if (live) setRows(list);
      },
      () => {
        /* Sin lista legible se enseña vacía. Sin estado de error
           propio porque lo único que se puede hacer con un widget es
           volver a abrirlo, y eso es recargar lo que hace cualquiera;
           lo que no puede ser es quedarse en «cargando» para siempre. */
        if (live) setRows([]);
      },
    );

    return () => {
      live = false;
    };
  }, [open]);

  /* ── lo que llega mientras tanto ──────────────────────────────
     Un solo sitio donde entra lo que llega del socket, con dos
     caminos: actualizar la fila a la que pertenece —aunque el panel
     esté cerrado, para que al abrirlo esté al día— y encender la
     insignia. Lo que NO se hace es decidir si es de un amigo o de un
     grupo: el servidor ya lo ha comprobado antes de entregarlo.

     Y lo que este efecto SÍ decide es la columna, con `threadIdFor`, y
     no el autor del mensaje. En un 1:1 coinciden —el hilo de GRACE es
     el hilo de quien escribió—, pero en un grupo no: usar el autor
     metería todos los mensajes del grupo en el hilo de la primera
     persona que escribió. Es la misma función que usa la pantalla del
     chat, y a propósito: si el widget y el chat pusieran cada uno su
     regla, lo que se ve en el globo y lo que se ve al abrir no serían
     el mismo hilo. */
  useEffect(() => {
    return listenChat((event) => {
      if (event.type !== "received") return;

      const { message } = event;
      const thread = threadIdFor(message, me);

      setRows((all) => {
        if (!all) return all;

        const known = all.some((conversation) => conversation.id === thread);
        if (!known) return all;

        return all
          .map((conversation) =>
            conversation.id === thread ? { ...conversation, lastMessage: message } : conversation,
          )
          .sort((a, b) => (b.lastMessage?.sentAt ?? 0) - (a.lastMessage?.sentAt ?? 0));
      });

      /* Los dos mapas, y no solo el del globo: si el panel está
         abierto, lo que acaba de llegar tiene que verse en su fila al
         instante, y es la fila la que se está leyendo. Lo que se acumule
         aquí con el panel cerrado no estorba a nadie, porque al abrir
         `shown` se sobrescribe con lo que hubiera. */
      setUnread((all) => bump(all, thread));
      setShown((all) => bump(all, thread));
    });
  }, [me]);

  const orb = useRef<HTMLButtonElement | null>(null);
  const dock = useRef<HTMLDivElement | null>(null);

  /* ── abrir y cerrar ───────────────────────────────────────────
     Los dos apagan la insignia, y no es un detalle: mirar la lista ES
     ver lo que ha llegado. Si solo se apagara al abrir, un mensaje que
     entra con el panel abierto encendería el globo al cerrarlo, y
     anunciaría algo que ya se estaba leyendo. */
  const close = useCallback((restoreFocus: boolean) => {
    setOpenedOn(null);
    setUnread(NONE);

    /* Con Escape el foco vuelve al círculo, porque se ha pulsado
       Escape sobre el panel y dejarlo en un nodo que ya no existe lo
       manda al principio del documento. Con un clic fuera no: quien ha
       pulsado fuera quiere estar en otra cosa, y robarle el foco ahí
       es peor que no devolverlo. */
    if (restoreFocus) orb.current?.focus();
  }, []);

  /* Abrir, en cambio, NO borra nada: lo que había sin mirar pasa a ser
     lo que enseñan las filas. Es el reparto de los dos contadores —el
     globo cuenta chats y la fila cuenta mensajes—, y es la razón de que
     sean dos mapas y no uno: si el único se apagara al abrir, la lista
     llegaría siempre a cero y el contador de cada fila no podría
     enseñar nunca nada distinto de un 0, que es un contador que no
     cuenta. `shown` no se vacía al cerrar porque al siguiente abrir lo
     sobrescribe entero. */
  const show = useCallback(() => {
    setShown(unread);
    setUnread(NONE);
    setOpenedOn(pathname);
  }, [pathname, unread]);

  useEffect(() => {
    if (!open) return;

    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };

    const outside = (event: PointerEvent) => {
      if (!dock.current?.contains(event.target as Node)) close(false);
    };

    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);

    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, close]);

  /* Los dos botones del pie también cierran el panel, así que apagan la
     insignia por el mismo motivo que `close`: la lista se ha visto. */
  const go = (href: string) => {
    setOpenedOn(null);
    setUnread(NONE);
    router.push(href);
  };

  /* Lo que va en la insignia: el número de CHATS que tienen algo sin
     mirar, no la suma de sus mensajes. Lo que se pregunta al ver un
     globo en la esquina de cualquier página es «¿hay algo?», y eso lo
     responde un 1 aunque hayan entrado veinte mensajes del mismo sitio.
     Cuántos son es ya una pregunta de la lista, y ahí la respuesta
     está a un clic, en la fila de cada conversación. */
  const pending = [...unread.values()].reduce((total, count) => total + (count > 0 ? 1 : 0), 0);

  return (
    <div className="cw-dock" ref={dock}>
      {open && (
        <div
          className="cw-panel"
          role="dialog"
          aria-label="Chat"
          /* El foco entra en el panel al abrirlo: si se queda en el
             círculo, el siguiente Tab se lo lleva al chip de cerrar en
             vez de a la lista, que es lo primero que hay que leer. */
          ref={(node) => {
            node?.querySelector<HTMLElement>("[data-cw-first]")?.focus();
          }}
        >
          <header className="flex items-center justify-between gap-3 border-b border-vector-line px-4 py-3">
            <h2 className="hud text-vector">CHAT</h2>

            <div className="flex items-center gap-3">
              <span className="hud text-vector-mid">
                {rows ? String(rows.length).padStart(2, "0") : "··"}
              </span>
              <button
                type="button"
                data-cw-first
                onClick={() => close(true)}
                aria-label="Close chat"
                className="-mr-1 cursor-pointer p-1 text-vector-dim transition-colors hover:text-neon"
              >
                <X size={14} strokeWidth={2} aria-hidden />
              </button>
            </div>
          </header>

          {/* Sin `aria-live` a propósito: la lista se anuncia entera
              cuando llega —cuatro filas de golpe— y lo que de verdad
              hay que oír es que se abre y se cierra. */}
          <div className="cw-list min-h-0 flex-1 overflow-y-auto" aria-busy={rows === null}>
            {rows === null ? (
              <ul aria-hidden>
                {[0, 1, 2].map((row) => (
                  <li key={row} className="flex items-center gap-3 px-4 py-3">
                    {/* ConversationMark en el widget es de 30, no de34:
                        aquí la marca lleva SU medida para que la fila
                        cargada no se ensanche. */}
                    <span
                      className="pilot-mark-skeleton"
                      style={{ "--pilot": "30px" } as React.CSSProperties}
                    />
                    <span className="flex-1 space-y-1">
                      <span className="chat-line-skeleton w-24" />
                      <span className="chat-line-skeleton w-40" />
                    </span>
                  </li>
                ))}
              </ul>
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
                <MessageSquare size={26} className="text-vector-off" aria-hidden />
                <p className="hud text-vector-dim">NO CONVERSATIONS YET</p>
                <p className="hud text-[0.8125rem] font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
                  The chat is between friends and groups. Add one and it shows up here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-vector-line">
                {rows.map((conversation) => {
                  const last = conversation.lastMessage;
                  /* Lo que la fila dice son MENSAJES, que es lo que aquí
                     se puede perder: en el globo el número es de chats,
                     y este es el sitio donde «cuánto se me ha perdido»
                     tiene sentido. Sale de `shown` y no de `unread`
                     porque `unread` ya está apagado con el panel
                     abierto —lo que se mira, se ha mirado—. */
                  const missed = shown.get(conversation.id) ?? 0;
                  const isNew = missed > 0;
                  /* Un grupo no se abre «con» alguien: se abre «en» un
                     sitio. La frase cambia porque el nombre del grupo
                     no es el de una persona, y un lector de pantalla
                     que oiga «with Squad» entiende que hay alguien
                     llamado Squad. */
                  const where =
                    conversation.kind === "group"
                      ? `Open the group ${conversation.title}`
                      : `Open the conversation with ${conversation.title}`;

                  return (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        onClick={() => go(`/chat?with=${conversation.id}`)}
                        className={rowClass(isNew)}
                        /* `aria-label` con lo que hay que oír, no con lo
                           que se ve: la fila enseña un fragmento del
                           mensaje y quien navega con lector de pantalla
                           necesita saber a QUIÉN lleva —y cuántos
                           mensajes sin ver se dice aquí, porque el
                           nombre del botón tapa el contenido. */
                        aria-label={`${where}${
                          isNew
                            ? ` — ${missed} unread ${missed === 1 ? "message" : "messages"}`
                            : ""
                        }`}
                      >
                        <ConversationMark conversation={conversation} size={30} />

                        <span className="min-w-0 flex-1">
                          <span
                            className={`hud block truncate ${
                              isNew ? "glow-text" : "text-vector-dim"
                            }`}
                          >
                            {conversation.title}
                          </span>
                          <span
                            className={`hud mt-1 block truncate text-[0.8125rem] font-normal normal-case tracking-normal ${
                              isNew
                                ? "text-vector"
                                : last?.author === me
                                  ? "text-vector-mid"
                                  : "text-vector-off"
                            }`}
                          >
                            {last ? (
                              <>
                                {last.author === me && "YOU: "}
                                {last.text}
                              </>
                            ) : (
                              "NO MESSAGES YET"
                            )}
                          </span>
                        </span>

                        {/* Cuenta y hora apiladas en la derecha: el número
                            manda, y así no le quita sitio al fragmento
                            del mensaje, que es lo que se lee de verdad
                            para decidir si se abre o no. */}
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          {isNew && (
                            <span className="cw-count" aria-hidden>
                              {missed > 99 ? "99+" : String(missed)}
                            </span>
                          )}

                          <span className="hud text-[0.5625rem] text-vector-off">
                            {last ? stamp(last.sentAt, true) : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <footer className="flex border-t border-vector-line">
            <button
              type="button"
              onClick={() => go("/chat")}
              className="hud flex flex-1 cursor-pointer items-center justify-center gap-2 py-3 text-vector-dim transition-colors hover:bg-neon/5 hover:text-neon"
            >
              OPEN CHAT
              <ArrowUpRight size={13} strokeWidth={2} aria-hidden />
            </button>

            <span className="w-px bg-vector-line" aria-hidden />

            <button
              type="button"
              /* La pantalla de amigos se unificó con el chat: el
                 buscador vive dentro de `/chat` tras la entrada
                 FRIENDS, y `?view=friends` es la que la abre. */
              onClick={() => go("/chat?view=friends")}
              className="hud flex flex-1 cursor-pointer items-center justify-center gap-2 py-3 text-vector-dim transition-colors hover:bg-neon/5 hover:text-neon"
            >
              <Users size={13} strokeWidth={2} aria-hidden />
              FIND PILOTS
            </button>
          </footer>
        </div>
      )}

      <button
        type="button"
        ref={orb}
        onClick={() => (open ? close(true) : show())}
        /* El número va en el nombre del botón y no en la insignia: la
           insignia está marcada como decorativa para que no la lea
           dos veces, así que sin esto quien va con lector de pantalla
           se encontraría con un globo que no dice nada. */
        aria-label={
          open
            ? "Close chat"
            : pending > 0
              ? `Open chat — ${pending} ${pending === 1 ? "conversation" : "conversations"} with new messages`
              : "Open chat"
        }
        aria-expanded={open}
        className="cw-orb"
      >
        {/* El halo solo mientras el panel está cerrado: encendido, lo
            que late es el borde de algo que ya está en pantalla. */}
        {!open && <span className="cw-halo" aria-hidden />}

        <span className="cw-tip" aria-hidden>
          CHAT
        </span>

        {open ? (
          <X size={22} strokeWidth={2} aria-hidden />
        ) : (
          <ChatIcon size={22} />
        )}

        {pending > 0 && !open && (
          /* Sin tope de «9+» aquí, que sí lleva la fila: son chats, no
             mensajes, y una conversación de más sigue siendo una
             conversación más que se puede abrir. */
          <span className="cw-badge" aria-hidden>
            {String(pending)}
          </span>
        )}
      </button>
    </div>
  );
}