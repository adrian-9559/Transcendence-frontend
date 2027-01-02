"use client";
import { useLanguage } from "@/components/i18n/language-provider";
import type { DictKey } from "@/lib/i18n";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Info, MessageSquare, Plus, Send, Users } from "lucide-react";
import { ConversationMark } from "@/components/chat/conversation-mark";
import { Friends } from "@/components/chat/friends";
import { GroupPanel } from "@/components/chat/group-panel";
import { NewMessagePanel } from "@/components/chat/new-message-panel";
import {
  authorIn,
  listConversations,
  listGroupMessages,
  listMessages,
  listenChat,
  listenStatus,
  mergeThread,
  sendMessage,
  threadIdFor,
  MESSAGE_LIMIT,
  type Conversation,
  type Message,
  type SocketStatus,
} from "@/lib/chat";
import { dayLine, stamp } from "@/lib/chat-time";
import { presenceOf, usePresence } from "@/lib/presence";
import { useAuth } from "@/components/auth/auth-provider";

/**
 * El chat: la lista de conversaciones a un lado, el hilo al otro.
 *
 * Todo el estado vive aquí dentro. Lo que llega por red entra por las
 * funciones de `lib/chat.ts` —que son las mismas de cuando esto era
 * de mentira— y lo que llega en vivo, por el WebSocket. Lo que este
 * archivo NO hace es normalizar, ordenar ni decidir de dónde sale un
 * mensaje: eso es de la capa de abajo, y el motivo de que siga
 * siendo así es que se pueda cambiar de sitio sin mover ni un JSX.
 *
 * ── Y AHORA TAMBIÉN GRUPOS ─────────────────────────────────────
 * Una fila de la lista es un amigo o un grupo, y la diferencia está en
 * tres sitios y en ninguno más: en la marca —`ConversationMark`—, en
 * el nombre que pone `title`, y en que un hilo de grupo tiene que
 * NOMBRAR a quien escribe porque no hay un solo «otro». El resto —el
 * compositor, el socket, los contadores— es exactamente el mismo
 * código, porque en el backend el hilo de un grupo y el de un amigo se
 * abren y se escriben con la misma llamada: un id y un texto.
 *
 * ── POR QUÉ ES TODO CLIENTE ───────────────────────────────────
 * Porque la página es privada y ya pasa por `requireUser` en el
 * servidor: lo que llega aquí es una sesión confirmada. Pedir la lista
 * desde el servidor y pasarla por props sería pedir lo mismo por otra
 * vía, con una diferencia —el servidor la pediría en cada render, y
 * esta lista cambia cada vez que mandas un mensaje—.
 */

/* ── las horas ───────────────────────────────────────────────
   Los formateadores y las dos reglas que los usan —la hora si el
   mensaje es de hoy, el día si es de otro— viven en `lib/chat-time`,
   porque el widget de la esquina los pinta igual y dos respuestas
   para «¿cuándo fue esto?» en el mismo proyecto es una de más. */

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
const STATUS_LABEL: Record<SocketStatus, DictKey | null> = {
  connecting: "chat.status.connecting",
  open: null,
  closed: "chat.status.reconnecting",
};

export function Chat() {
  const { t, locale } = useLanguage();
  const { user } = useAuth();
  const me = user?.id ?? null;

  /* El piloto con el que se llega desde la pantalla de amigos, sin
     pasar por la URL: el enlace deja su id en el `sessionStorage`
     («ll.chat.with») y navega a `/chat` pelado. Se recoge UNA vez,
     al montar, y solo abre algo si es de alguien que está en la
     lista: un id que no sea un amigo no abre nada, y ese es el mismo
     comportamiento que tiene la ruta del backend —404 si no sois
     amigos— sin haber gastado una petición. */
  const [wanted, setWanted] = useState<string | null>(null);

  /* `null` mientras no hay respuesta. Distinto de `[]`: una lista vacía
     es «no tienes conversaciones» y esto es «todavía no lo sé». La
     diferencia es la que separa un chat vacío de un chat que carga. */
  const [conversations, setConversations] = useState<Conversation[] | null>(null);

  /* El panel de crear grupo, y el id del grupo cuyo panel de gestión
     está abierto. Son dos estados y no uno: uno abre un formulario y el
     otro abre la gestión de un grupo concreto, y no hay nada que los
     junte. */
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState<string | null>(null);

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
   * Los grupos cuyo historial NO se puede leer todavía.
   *
   * Es un `Set` y no un `boolean` porque la respuesta es por grupo, y
   * porque un grupo que sí tiene historial no puede ensuciar al que no
   * lo tiene: en una lista de diez grupos, que uno nuevo salga con el
   * aviso puesto sería mentir sobre los otros nueve.
   *
   * Solo lo rellena un 404 de `/api/groups/:id/messages`, que hoy es
   * siempre —la ruta no está en el backend, `BACKEND-PEDIDO.md` §4— y
   * que deja de serlo sola en cuanto exista, sin tocar este archivo.
   */
  const [blind, setBlind] = useState<ReadonlySet<string>>(() => new Set());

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

  /* Quién tiene el chat abierto, del registro de conexiones del
     backend. Va en un hook de `lib/presence.ts` y no en un `useState`
     de aquí, por la misma razón que la lista de mensajes: no se guarda
     en una ventana de React algo que sigue cambiando mientras esa
     ventana está cerrada. Se suscribe aquí además de en
     `ConversationMark` —que también lo hace, porque pinta su punto—
     porque el rótulo de al lado lo decide esta pantalla. */
  const presenceNow = usePresence();

  /* Qué panel se ve en una pantalla estrecha. `true` en cuanto se elige
     una conversación, y no antes: entrar al chat enseña la lista, que es
     lo único que se puede elegir sin haber abierto nada. En pantalla
     ancha los dos paneles están siempre y esto no se lee —el CSS lo
     ignora por encima del breakpoint—, así que es un estado que solo
     existe en el móvil y que en el escritorio no cuesta nada.

     Si se llega desde un amigo concreto (traspaso por
     `sessionStorage`, ver el efecto de abajo), en un móvil lo que se
     quiere ver es SU hilo, no la lista con su nombre en una posición
     que puede no ser la primera. */
  const [threadOnly, setThreadOnly] = useState(false);

  /* ── qué se ve en el panel principal ───────────────────────
     El hilo o la gestión de amigos, a la manera de Discord: la
     lista lleva una entrada fija de AMIGOS arriba de las
     conversaciones, y elegirla cambia el panel de la derecha en
     vez de navegar a otra página. Llegar con la señal de la vista
     de amigos (la deja `/friends` en el sessionStorage) la fija al
     entrar, y un piloto concreto (`ll.chat.with`) manda sobre
     ella: llegar con un piloto es llegar a SU hilo, no al buscador.
     Se recoge tras el primer render a propósito: leer el
     sessionStorage en el inicializador haría el HTML del servidor
     y el del cliente distintos. */
  const [view, setView] = useState<"thread" | "friends">("thread");

  useEffect(() => {
    try {
      const withId = window.sessionStorage.getItem("ll.chat.with");
      if (withId) {
        window.sessionStorage.removeItem("ll.chat.with");
        setWanted(withId);
        setThreadOnly(true);
        return;
      }

      if (window.sessionStorage.getItem("ll.chat.view") === "friends") {
        window.sessionStorage.removeItem("ll.chat.view");
        setView("friends");
      }
    } catch {
      // Sin almacenamiento: se entra en la vista normal.
    }
  }, []);

  /* ── el hilo que se ha pedido al entrar ───────────────────────
     El id del traspaso (estado desde el efecto de arriba) se
     RESUELVE contra la lista al derivarlo, no se persigue con un
     efecto: en cuanto la lista llega, `wantedOpen` ya encaja solo.

     Y si el id no está en la lista —alguien que dejó de ser amigo
     entre medias— la condición es falsa y se cae al primer hilo de
     siempre, sin haber gastado una petición. Es el mismo 404 que
     diría el backend, pero sin la ida y vuelta.

     Funciona igual con un grupo que con un amigo, y no por casualidad:
     los dos son `id` de la lista, y un UUID de grupo no puede
     colisionar con un UUID de piloto. Es la misma razón por la que el
     traspaso no necesita un canal aparte para cada tipo. */
  const wantedOpen =
    wanted !== null && conversations?.some((conversation) => conversation.id === wanted)
      ? wanted
      : null;

  const openId = chosenId ?? wantedOpen ?? conversations?.[0]?.id ?? null;
  const open = conversations?.find((c) => c.id === openId) ?? null;
  const messages = openId ? (threads[openId] ?? null) : null;

  /* Un grupo tiene a varias personas escribiendo y solo una se pone a
     la derecha: el resto necesita su nombre al lado de la burbuja, y
     sin saber que el hilo es de grupo eso se pinta en todas partes. */
  const isGroup = open?.kind === "group";

  /* La presencia de quien tiene el hilo abierto, del estado entero y en
     este fotograma, y no del campo que traía la fila al llegar de la
     lista: el punto de la cabecera tiene que seguir siendo verdad
     cuando el piloto de al lado abre o cierra la pestaña. En un grupo
     no se calcula, que es lo que dice el `null`: un grupo no está ni
     deja de estar, y lo que está son sus miembros. */
  const openPresence = open && !isGroup ? presenceOf(open, presenceNow) : null;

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
     Una sola vez al montar, y cada vez que un panel de grupo avisa de
     que ha cambiado algo. El flag `mounted` es el del repo: dos
     navegaciones seguidas pueden devolver las respuestas en desorden y
     quedarse con la más antigua dejaría la lista mintiendo.

     Se pone a `true` en el cuerpo del efecto y no solo al inicializar
     el `ref`, y eso es lo que importa: con React StrictMode en
     desarrollo el efecto se monta, se limpia y se vuelve a montar, y un
     `ref` que solo se inicializa se queda en `false` para siempre —la
     lista no cargaría nunca—. Ponerlo a `true` en cada montaje es lo
     que hace que sobreviva. */
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  const reloadConversations = useCallback(() => {
    void listConversations().then(
      (list) => {
        if (mounted.current) setConversations(list);
      },
      () => {
        /* Un fallo al pintar la lista se enseña como lista vacía: el
           chat no tiene estado de error propio porque la única cosa
           que se puede hacer con él es volver a entrar, y recargar es
           lo que hace cualquiera. Lo que no se puede es dejar la
           pantalla en «cargando» para siempre, que es lo que pasa si
           el fallo se guarda en un estado que nadie mira. */
        if (mounted.current) setConversations([]);
      },
    );
  }, []);

  useEffect(() => {
    reloadConversations();
  }, [reloadConversations]);

  /* ── el hilo abierto ─────────────────────────────────────────
     La condición mira `loaded` y no `threads`, y esa es toda la
     diferencia entre esto y la versión que estaba rota: que haya
     mensajes en memoria no significa que el hilo esté cargado, porque
     un mensaje en vivo crea la entrada por su cuenta.

     Y al llegar el historial hay que FUSIONAR, no sustituir. Ese
     mensaje en vivo también va a estar en la respuesta del servidor
     —es el mismo mensaje, guardado— y hay un caso más: el que se
     mandó optimista y que el servidor quizá no ha confirmado todavía.
     Sustituir el array entero sería tirar los dos.

     Y el historial se pide por la puerta que corresponde al `kind`.
     No es una comparación por el `id` —«¿esto es un grupo?» se
     contesta con el tipo de la fila y no adivinando por la forma del
     UUID—: la fila de la lista ya sabe qué es, y volver a preguntarle
     al backend sería una petición por abrir un hilo. */
  useEffect(() => {
    if (!openId || loaded.has(openId)) return;

    let live = true;

    /* Un mismo cierre para los dos caminos: los dos marcan el hilo como
       cargado, los dos ponen la marca de leído y los dos fusionan.
       Lo que los distingue es de dónde sale la lista y si viene con
       un aviso, así que se resuelve a una promesa con la misma forma
       y no con un `if` en los dos lados del `then`. */
    const history = isGroup
      ? listGroupMessages(openId).then((result) => {
          /* El aviso se guarda solo si el hilo terminó de llegar: si
             la petición falla del todo, esto no es «no hay historial»,
             es «no se ha podido mirar», y la pantalla ya enseña lo
             que hay sin decir ninguna de las dos cosas. */
          if (live && !result.available) {
            setBlind((all) => new Set(all).add(openId));
          }

          return result.messages;
        })
      : listMessages(openId);

    void history.then(
      (messages) => {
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
          [openId]: mergeThread(messages, all[openId] ?? []),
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
  }, [openId, loaded, isGroup]);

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
     el servidor ya ha comprobado la amistad —o la membresía del
     grupo— antes de entregarlo, así que un mensaje que llega es de
     alguien con quien se puede hablar. Volver a comprobarlo sería un
     segundo criterio de quién es amigo, y dos criterios divergen.

     Y lo que SÍ decide este efecto es en qué columna va el mensaje,
     porque de eso hay que decirlo una vez. `threadIdFor` lo tiene
     claro: si el destino no es yo, es un grupo, y el hilo es el del
     grupo. Con un amigo, el destino soy yo y el hilo es el del autor.
     Sin esa decisión, todos los mensajes de un grupo —los escribe
     cualquiera— acabarían apilados en el hilo de quien lo escribió. */
  useEffect(() => {
    return listenChat((event) => {
      if (event.type === "received") {
        const { message } = event;
        const thread = threadIdFor(message, me);

        setThreads((all) => {
          const current = all[thread];

          /* Deduplicar por id: un mensaje enviado justo al recargar
             puede venir por el historial y por el socket, y sin esto
             aparecería dos veces seguidas en el hilo. */
          if (current?.some((existing) => existing.id === message.id)) return all;

          return { ...all, [thread]: [...(current ?? []), message] };
        });

        /* La conversación puede no estar cargada todavía —es una que
           no se ha abierto— y aun así hay que subirla en la lista: es
           la señal de que hay algo nuevo, que es justo para lo que
           sirve la lista. */
        setConversations((all) => {
          if (!all) return all;

          const known = all.some((conversation) => conversation.id === thread);

          if (!known) return all;

          return all
            .map((conversation) =>
              conversation.id === thread ? { ...conversation, lastMessage: message } : conversation,
            )
            .sort((a, b) => (b.lastMessage?.sentAt ?? 0) - (a.lastMessage?.sentAt ?? 0));
        });

        /* Y ya está: no hay contador que sumar ni que reiniciar cuando llega
           uno. El número de no leídos se deriva de los mensajes que hay
           en el hilo, así que añadir el mensaje ES actualizarlo, y
           llevar las dos cuentas a la vez sería llevar una de más. */
      }
    });
  }, [openId, me]);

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
      /* El hilo en el que se pinta es su destino, y por eso aquí no es
         el autor: en un grupo el destino es el grupo, y un mensaje que
         se pinta con el destino equivocado —o sin destino— aparecería
         en la columna de otra persona en cuanto el servidor lo
         confirmara con el `to` bueno. */
      to: openId,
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
    "pixel-case w-full resize-none bg-transparent px-3 py-2.5 " +
    "leading-relaxed text-vector normal-case outline-none " +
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
    >
      {/* ── la lista ────────────────────────────────────────── */}
      <aside
        className="chat-side relative flex min-h-0 w-full shrink-0 flex-col border-b border-vector-line lg:w-80 lg:border-r lg:border-b-0"
        aria-label={t("chat.conversationsAria")}
      >
        {/* ── arriba: amigos, y el rótulo de los mensajes con su «+» ──
            Como en Discord: AMIGOS es una entrada fija encima de todo
            —se elige y cambia el panel de la derecha— y debajo, un
            separador con MESSAGES y un «+» pequeño que abre el mensaje
            nuevo. Desde ahí, una persona es un chat y varias un grupo. */}
        <button
          type="button"
          onClick={() => {
            setView("friends");
            setThreadOnly(true);
          }}
          aria-current={view === "friends" ? "true" : undefined}
          className={`${listClass} flex items-center gap-3 border-b border-vector-line ${
            view === "friends" ? "border-l-neon bg-neon/10" : ""
          }`}
        >
          <span className="flex size-[34px] shrink-0 items-center justify-center border border-vector-line text-vector-dim">
            <Users size={16} strokeWidth={2} aria-hidden />
          </span>
          <span className="pixel-case min-w-0 flex-1 text-vector">{t("chat.friends")}</span>
          <ChevronRight size={16} strokeWidth={2} aria-hidden className="shrink-0 text-vector-dim" />
        </button>

        <div className="flex items-center justify-between py-1.5 pr-2 pl-4">
          <h2 className="hud text-[0.625rem] text-vector-mid">{t("chat.messages")}</h2>
          <button
            type="button"
            onClick={() => setCreating(true)}
            aria-label={t("chat.newMessage")}
            title={t("chat.newMessage")}
            className="flex size-8 cursor-pointer items-center justify-center text-vector-dim transition-colors hover:text-neon"
          >
            <Plus size={15} strokeWidth={2} aria-hidden />
          </button>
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
                  <span className="block size-[34px] shrink-0 rounded-full bg-vector-line" />
                  <span className="flex-1 space-y-2">
                    <span className="block h-2 w-24 bg-vector-line" />
                    <span className="block h-2 w-40 bg-vector-line" />
                  </span>
                </li>
              ))}
            </ul>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <MessageSquare size={28} className="text-vector-off" aria-hidden />
              <p className="hud text-vector-dim">{t("chat.noConversations")}</p>
              <p className="pixel-case font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
                {t("chat.emptyHint")}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-vector-line">
              {conversations.map((conversation) => {
                /* Lo que está en pantalla como conversación es solo
                   lo que está abierto Y en la vista de hilo: con la
                   vista de amigos no hay hilo en el panel, y una fila
                   destacada al lado de un buscador mentiría. */
                const active = view === "thread" && conversation.id === openId;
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
                        setView("thread");
                        setThreadOnly(true);
                      }}
                      aria-current={active ? "true" : undefined}
                      className={`${listClass} flex items-center gap-3 ${
                        active ? "border-l-neon bg-neon/10" : ""
                      }`}
                    >
                      <ConversationMark conversation={conversation} size={34} />

                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span
                            className={`pixel-case truncate ${
                              pending > 0 ? "text-vector" : "text-vector-dim"
                            }`}
                          >
                            {conversation.title}
                          </span>
                          <span className="hud shrink-0 text-[0.625rem] text-vector-mid">
                            {last ? stamp(last.sentAt, true, locale) : ""}
                          </span>
                        </span>

                        <span className="mt-1 flex items-center gap-2">
                          {last ? (
                            <span
                              className={`pixel-case font-normal normal-case tracking-normal truncate ${
                                last.author === me ? "text-vector-mid" : "text-vector-off"
                              }`}
                            >
                              {last.author === me ? `${t("chat.you")}: ` : ""}
                              {last.text}
                            </span>
                          ) : (
                            <span className="pixel-case font-normal normal-case tracking-normal text-vector-off truncate">
                              {t("chat.noMessagesYet")}
                            </span>
                          )}

                          {/* El grupo enseña su cuenta al lado de la
                              previa, porque una fila de grupo con el
                              mismo aspecto que una de piloto no dice
                              cuántas personas están escribiendo ahí— y
                              eso es justo lo que hace que un grupo se
                              use de otra manera. */}
                          {conversation.kind === "group" && (
                            <span className="hud shrink-0 text-[0.5625rem] text-vector-off">
                              {t("chat.membersIn", { n: conversation.members.length })}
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
        aria-label={
          view === "friends"
            ? t("chat.friendsAria")
            : open
              ? open.kind === "group"
                ? t("chat.conversationGroup", { name: open.title })
                : t("chat.conversationWith", { name: open.title })
              : t("chat.conversation")
        }
      >
        {view === "friends" ? (
          /* ── la vista de amigos ─────────────────────────────
              El mismo componente de siempre —buscador, solicitudes,
              lista— dentro del panel principal, a la manera de
              Discord: no hay una segunda página para los amigos,
              hay una segunda cara de ESTA. Sus filas de «CHAT»
              siguen enlazando a `/chat?with=`, que abre el hilo
              de ese piloto en esta misma pantalla. */
          <Friends
            back={
              <button
                type="button"
                onClick={() => setThreadOnly(false)}
                className="chat-back hud -ml-1 mr-2 flex shrink-0 cursor-pointer items-center py-1 pr-1 text-vector-dim transition-colors hover:text-neon"
                aria-label={t("chat.backToConversations")}
              >
                <ArrowLeft size={16} strokeWidth={2} aria-hidden />
              </button>
            }
          />
        ) : open ? (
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
                aria-label={t("chat.backToConversations")}
              >
                <ArrowLeft size={16} strokeWidth={2} aria-hidden />
              </button>

              {/* Aquí sí el avatar se mueve. Es el único sitio de la
                  pantalla donde hay UNA persona y no una lista: el
                  criterio de dejar la multitud quieta es justo el que
                  aquí se invierte. En un grupo no hay una sola persona
                  —y su marca es un glifo quieto, que para eso existe—:
                  la cabecera enseña cuántos son. */}
              <ConversationMark conversation={open} size={38} live />

              <div className="min-w-0 flex-1">
                <h2 className="pixel-case font-semibold truncate text-vector">{open.title}</h2>
                <p className="hud mt-0.5 text-[0.625rem] text-vector-mid">
                  {/* El estado del socket y la presencia del otro piloto
                      son dos cosas distintas y no se mezclan: el socket
                      dice si ESTA pestaña puede enviar, y la presencia
                      dice si el OTRO está por aquí. Una pantalla que los
                      juntara enseñaría «ONLINE» con el chat caído. */}
                  {status !== "open" && (
                    <>
                      <span>{STATUS_LABEL[status] ? t(STATUS_LABEL[status]) : ""}</span>
                      <span className="mx-1.5">·</span>
                    </>
                  )}
                  {/* Y en un grupo la presencia no existe: lo que hay
                      son miembros, y son una cuenta, no un estado. */}
                  {isGroup ? (
                    t(open.members.length === 1 ? "chat.pilots.one" : "chat.pilots.other", { n: open.members.length })
                  ) : (
                    <>
                      {openPresence === "online" && <span className="glow-text">{t("chat.online")}</span>}
                      {openPresence === "recently" && t("presence.recently")}
                      {openPresence === "offline" && t("presence.offline")}
                    </>
                  )}
                </p>
              </div>

              {/* El botón de gestionar el grupo, solo en un hilo de
                  grupo: es la «info del grupo» de WhatsApp, y en un hilo
                  de amigo no hay nada que gestionar porque no hay nadie
                  más. */}
              {isGroup && (
                <button
                  type="button"
                  onClick={() => setManaging(open.id)}
                  className="hud -mr-1 shrink-0 cursor-pointer p-1 text-vector-dim transition-colors hover:text-neon"
                  aria-label={t("chat.manageGroup", { name: open.title })}
                >
                  <Info size={16} strokeWidth={2} aria-hidden />
                </button>
              )}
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
                <p className="hud py-6 text-center text-vector-mid">{t("chat.loading")}</p>
              ) : messages !== null && messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-4 py-10 text-center">
                  <ConversationMark conversation={open} size={52} />

                  {/* El caso más caro de esta pantalla es el que NO se
                      puede pintar como si no pasara nada: un grupo sin
                      historial legible. La ruta que lo lee no está en el
                      backend todavía —`BACKEND-PEDIDO.md` §4—, así que
                      lo que se ve es un hilo vacío con un aviso debajo.
                      Sin el aviso, «no hay mensajes» y «no hay forma de
                      mirar» son la misma pantalla, y quien está en ella
                      no tiene manera de saber que hay mensajes que no se
                      le enseñan. */}
                  {isGroup && blind.has(open.id) ? (
                    <>
                      <p className="hud text-vector-dim">{t("chat.quiet")}</p>
                      <p className="pixel-case max-w-md font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
                        {t("chat.noGroupHistory")}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="hud text-vector-dim">
                        {isGroup
                          ? t("chat.noMessagesInGroup", { name: open.title })
                          : t("chat.noMessagesWith", { name: open.title })}
                      </p>
                      <p className="pixel-case font-normal normal-case leading-relaxed tracking-normal text-vector-mid">
                        {t("chat.saySomething")}
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <ul className="space-y-1">
                  {messages?.map((message, index) => {
                    const mine = message.author === me;
                    const previous = index > 0 ? messages[index - 1] : null;
                    const newDay =
                      !previous ||
                      dayLine(previous.sentAt, locale) !== dayLine(message.sentAt, locale);
                    /* Dos del mismo piloto seguidos se juntan: el segundo
                       no vuelve a escribir el nombre, y queda pegado al
                       de arriba. Un salto de día o un cambio de manos
                       rompe el grupo. */
                    const grouped = !newDay && previous?.author === message.author;
                    /* En un grupo hay que poner NOMBRE en cada burbuja:
                       dos mensajes seguidos de personas distintas se
                       parecen muchísimo, y en un 1:1 no hace falta porque
                       la cabecera ya dice con quién se está hablando. El
                       autor sale de los miembros que el backend manda
                       con cada fila del grupo, y se queda en `null` si
                       no está —en vez de inventarse un nombre—. */
                    const author = isGroup && !mine ? authorIn(open, message.author) : null;
                    const byline = grouped ? null : mine ? t("chat.you") : (author?.name ?? null);

                    return (
                      <li key={message.id}>
                        {newDay && (
                          <p className="hud my-5 flex items-center gap-3 text-[0.625rem] text-vector-off">
                            <span className="h-px flex-1 bg-vector-line" />
                            {dayLine(message.sentAt, locale)}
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
                            /* `data-theme` en el marco, por lo mismo que
                               en `PilotMark`: el color del autor sale de
                               la paleta del proyecto y no de un
                               hexadecimal escrito aquí. Un piloto sin
                               acento —`hue` a `null`, que pasa— saldría
                               con el color por defecto del navegador,
                               que no es ninguno de los del proyecto. */
                            data-theme={author?.hue ?? undefined}
                          >
                            {byline && (
                              <p
                                className="hud mb-1 text-[0.5625rem]"
                                style={
                                  author?.hue
                                    ? { color: "var(--color-neon)" }
                                    : undefined
                                }
                              >
                                {byline}
                              </p>
                            )}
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
                              {stamp(message.sentAt, false, locale)}
                              {message.state === "pending" && ` · ${t("chat.sending")}`}
                              {message.state === "failed" && ` · ${t("chat.notDelivered")}`}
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
              {/* El `block` del textarea importa: un textarea es «inline» y
                  deja debajo el hueco de las letras con rabo; con él, el
                  botón de enviar quedaba unos píxeles más bajo que la caja. */}
              <div className="relative min-w-0 flex-1">
                <label className="sr-only" htmlFor="chat-draft">
                  {t("chat.messagePlaceholder")}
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
                  placeholder={t("chat.messagePlaceholder")}
                  aria-describedby={nearing ? "chat-draft-count" : undefined}
                  className={`${composerClass} block max-h-32 min-h-[2.75rem] w-full border border-vector-line focus:border-neon/60`}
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
                aria-label={t("chat.send")}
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
            <MessageSquare size={30} className="text-vector-off" aria-hidden />
            <p className="hud text-vector-dim">{t("chat.noConversationOpen")}</p>
            {/* En el móvil este panel tapa la lista, así que necesita su
                propia vuelta: si la conversación desaparece estando
                abierta —otro borra el grupo, te echan—, sin esto no
                habría forma de salir. En el escritorio la lista está al
                lado y el botón se esconde (`chat-back`). */}
            <button
              type="button"
              onClick={() => {
                setChosenId(null);
                setThreadOnly(false);
              }}
              className="chat-back hud flex cursor-pointer items-center gap-1.5 border border-vector-line px-3 py-2 text-[0.625rem] text-vector-dim transition-colors hover:border-neon/60 hover:text-neon"
            >
              <ArrowLeft size={14} strokeWidth={2} aria-hidden />
              {t("chat.backToChats")}
            </button>
          </div>
        )}
      </section>

      {/* ── los paneles ──────────────────────────────────────────
          Se montan al final y no al principio porque son lo de encima:
          no forman parte de la cuadrícula del chat, y ponerlos antes
          sería pintar un modal encima de otro sitio por accidente. */}
      {creating && (
        <NewMessagePanel
          onClose={() => setCreating(false)}
          onOpen={(id, isNew) => {
            setCreating(false);

            /* Un grupo recién creado es una conversación nueva y hay que
               volver a pedir la lista; un chat con un amigo ya está en
               ella, solo hay que abrirlo. */
            if (isNew) reloadConversations();
            setReadAt((all) => ({ ...all, [id]: Date.now() }));
            setChosenId(id);
            setView("thread");
            setThreadOnly(true);
          }}
        />
      )}

      {managing && (
        <GroupPanel
          groupId={managing}
          me={me}
          onClose={() => setManaging(null)}
          onChanged={reloadConversations}
          onGone={() => {
            /* El grupo ya no está: se suelta y, en el móvil, se vuelve a
               la lista. Dejarlo elegido enseñaba «NO CONVERSATION OPEN»
               en un panel sin botón de vuelta. */
            setManaging(null);
            setChosenId(null);
            setThreadOnly(false);
            reloadConversations();
          }}
        />
      )}
    </div>
  );
}
