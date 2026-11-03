import { Users } from "lucide-react";
import { PilotMark } from "@/components/profile/pilot-mark";
import { PresenceDot } from "@/components/chat/presence-dot";
import type { Conversation } from "@/lib/chat";
import { presenceOf, usePresence } from "@/lib/presence";

/**
 * La cara de una fila de conversación: un piloto o un grupo.
 *
 * Existe porque hay tres sitios que pintan esta marca —la lista del
 * chat, su cabecera y las filas del widget— y los tres tienen que
 * distinguir un amigo de un grupo de la MISMA manera. Con tres
 * `<PilotMark>` sueltos, el icono de la multitud se añade en uno y se
 * olvida en otro, y entonces hay dos listas de conversaciones que no
 * parecen la misma pantalla.
 *
 * Un grupo no tiene cabeza —no hay nadie que lo represente—, así que
 * sale el glifo de la multitud en el mismo círculo y con la misma
 * medida. Deliberadamente SIN color: si el marco tomara el acento de un
 * miembro, el grupo cambiaría de color cada vez que cambiase la
 * lista, y eso es justo cuando alguien lo está mirando.
 *
 * ── Y EL PUNTO DE PRESENCIA ──────────────────────────────────
 * En un hilo de dos la marca lleva el punto de estado del piloto,
 * igual que la lista de amigos: es lo que responde «¿está por aquí?»
 * sin abrir la conversación. En un grupo no, porque un grupo no está
 * ni conectado ni desconectado —lo que está o no lo están sus
 * miembros— y pintarle un punto sería decir algo que no es.
 *
 * ── Y QUIÉN DECIDE ESE PUNTO ─────────────────────────────────
 * `presenceOf`, con la presencia de `usePresence`. Ni esta marca ni el
 * widget la calculan: son tres pintores con la misma pregunta y una
 * sola respuesta, y están los tres en `lib/presence.ts` porque una copia
 * de la regla en cada uno es la forma más rápida de que digan cosas
 * distintas. El `usePresence` no está de adorno tampoco: es el que
 * repinta esta marca cuando alguien se conecta o se desconecta, y sin
 * él el punto se quedaría con lo que se sabía al cargar la lista.
 */
export function ConversationMark({
  conversation,
  size = 40,
  live = false,
}: {
  conversation: Conversation;
  /** La medida del marco, en píxeles. La misma que se le pasa al `PilotMark`. */
  size?: number;
  /** Los ojos miran al cursor. Solo tiene sentido en una cabecera. */
  live?: boolean;
}) {
  /* El `usePresence` va encima del `return` del grupo y no debajo, que
     es donde se puede usar la cabeza: un hook tras un return condicional
     se salta en una render y en otra no, y el resultado es React
     quejándose solo cuando alguien abre un grupo. */
  const presence = usePresence();

  if (conversation.kind === "group") {
    return (
      <div
        className="grid shrink-0 place-items-center rounded-full border border-vector-line leading-none text-vector-mid"
        style={{ "--pilot": `${size}px` } as React.CSSProperties}
        /* El glifo no dice nada que el nombre de al lado no diga, y en
           una lista de seis filas eso son seis anuncios de más para
           quien va con lector de pantalla. */
        aria-hidden
      >
        <Users size={Math.round(size * 0.5)} strokeWidth={1.75} />
      </div>
    );
  }

  return (
    <span className="relative inline-grid shrink-0 place-items-center leading-none">
      <PilotMark
        avatar={conversation.avatar}
        avatarUrl={conversation.avatarUrl}
        hue={conversation.hue}
        size={size}
        live={live}
      />
      <PresenceDot presence={presenceOf(conversation, presence)} />
    </span>
  );
}
