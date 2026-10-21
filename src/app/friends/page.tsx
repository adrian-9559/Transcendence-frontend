import { redirect } from "next/navigation";

/**
 * La pantalla de amigos ya no existe sola: se unificó con el chat a la
 * manera de Discord. Lo que antes era `/friends` —buscar pilotos,
 * aceptar solicitudes, quitar amigos— ahora es la entrada fija FRIENDS
 * de la lista de conversaciones, en `/chat`.
 *
 * Esta ruta queda como puerta de atrás: los enlaces viejos —guardados
 * en marcadores, en el chat del widget, en cualquier sitio— siguen
 * funcionando, y llegan a la vista de amigos de la pantalla unificada
 * gracias al `?view=friends`. Sin la redirección, un enlace de toda la
 * vida acabaría en un 404 y la gente creería que la función se quitó.
 *
 * No lleva `requireUser`: no hay datos que proteger aquí, y el destino
 * —`/chat`— ya pasa por su propio `requireUser`, que es el que manda.
 */

export default function FriendsPage() {
  redirect("/chat?view=friends");
}
