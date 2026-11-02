import { Chat } from "@/components/chat/chat";
import { requireUser } from "@/lib/dal";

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

export const metadata = {
  title: "CHAT — LUNAR LANDER",
  description: "Talk to the other pilots between flights.",
};

export default async function ChatPage() {
  await requireUser();

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14">
      <div className="wire bg-void p-4 sm:p-6">
        <h1 className="hud mb-6 text-neon !text-[1.35rem] sm:!text-[1.65rem]">
          CHAT
        </h1>
        <Chat />
      </div>
    </main>
  );
}
