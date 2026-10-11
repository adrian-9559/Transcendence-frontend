import { Chat } from "@/components/chat";
import { requireUser } from "@/lib/dal";

/**
 * La pantalla del chat.
 *
 * Ruta privada, y la protección va aquí, en la página, con `requireUser`
 * —igual que en `/profile` y por el mismo motivo: un layout no se vuelve
 * a renderizar al navegar, así que protegida ahí dejaría de aplicarse en
 * el siguiente clic del dock—. El proxy también la cierra, pero eso es
 * una comprobación de navegación y no protege datos.
 *
 * La página no le pasa nada al chat y no es un descuido: todo lo que hay
 * aquí dentro es estado de sesión —qué hay en pantalla, qué se está
 * escribiendo, qué hilo se ha abierto—, y eso no existe todavía en el
 * servidor. Lo único real es el piloto, y ese lo lee el propio chat de
 * `useAuth`, que ya tiene la sesión confirmada en el contexto.
 */

export const metadata = {
  title: "CHAT — LUNAR LANDER",
  description: "Talk to the other pilots between flights.",
};

export default async function ChatPage() {
  await requireUser();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14">
      <div className="mb-8 flex items-baseline justify-between border-b border-vector-line pb-3">
        <h1 className="hud glow-text">CHAT</h1>
        <span className="hud text-vector-mid">FRIENDS</span>
      </div>

      <Chat />

      <p className="hud mt-10 text-vector-mid">
        PLACEHOLDER DATA — WIRED TO THE BACKEND ONCE THE MODULE LANDS
      </p>
    </main>
  );
}
