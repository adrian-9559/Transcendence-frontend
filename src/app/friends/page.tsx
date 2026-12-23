"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * La pantalla de amigos ya no existe sola: se unificó con el chat a la
 * manera de Discord. Lo que antes era `/friends` —buscar pilotos,
 * aceptar solicitudes, quitar amigos— ahora es la entrada fija FRIENDS
 * de la lista de conversaciones, en `/chat`.
 *
 * Esta ruta queda como puerta de atrás: los enlaces viejos —guardados
 * en marcadores, en el chat del widget, en cualquier sitio— siguen
 * funcionando, y llegan a la vista de amigos de la pantalla unificada.
 * La señal «abre en amigos» viaja en el `sessionStorage` de la
 * pestaña («ll.chat.view»), no en la URL: `/chat` se queda pelado.
 * Sin esta ruta, un enlace de toda la vida acabaría en un 404 y la
 * gente creería que la función se quitó.
 *
 * No lleva `requireUser`: no hay datos que proteger aquí, y el destino
 * —`/chat`— ya pasa por su propio `requireUser`, que es el que manda.
 * Es un Client Component porque la señal se deja en un almacenamiento
 * que solo existe en el navegador.
 */
export default function FriendsPage() {
  const router = useRouter();

  useEffect(() => {
    try {
      window.sessionStorage.setItem("ll.chat.view", "friends");
    } catch {
      // Sin almacenamiento se entra en la vista normal del chat.
    }
    router.replace("/chat");
  }, [router]);

  return null;
}
