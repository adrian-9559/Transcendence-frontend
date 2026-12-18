import { Chat } from "@/components/chat/chat";
import { PageShell } from "@/components/layout/page-shell";
import { requireUser } from "@/lib/dal";
import { serverLocale, serverT } from "@/lib/i18n-server";

/**
 * La pantalla del chat.
 *
 * Ruta privada, y la protección va aquí, en la página, con `requireUser`
 * —igual que en `/profile` y por el mismo motivo: un layout no se vuelve
 * a renderizar al navegar, así que protegida ahí dejaría de aplicarse en
 * el siguiente clic del dock—. El proxy también la cierra, pero eso es una
 * comprobación de navegación y no protege datos.
 *
 * La página no le pasa nada al chat y no es un descuido: lo que hay
 * dentro es estado de sesión —qué hay en pantalla, qué se está
 * escribiendo, qué hilo se ha abierto—, y eso no existe en el servidor.
 * Lo único real es el piloto, y ese lo lee el propio chat de `useAuth`,
 * que ya tiene la sesión confirmada en el contexto.
 */

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("chat.title")} — LUNAR LANDER`,
    description: t("meta.chat.description"),
  };
}

export default async function ChatPage() {
  await requireUser();

  return (
    <PageShell framed={false} className="flex-none pb-4 sm:pb-6">
      <Chat />
    </PageShell>
  );
}
