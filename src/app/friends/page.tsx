import { Friends } from "@/components/friends";
import { requireUser } from "@/lib/dal";

/**
 * La pantalla de amigos.
 *
 * Ruta privada, y la protección va aquí, en la página, con `requireUser`
 * —igual que en `/chat` y por el mismo motivo: un layout no se vuelve a
 * renderizar al navegar, así que protegida ahí dejaría de aplicarse en el
 * siguiente clic del dock—. El proxy también la cierra, pero eso es una
 * comprobación de navegación y no protege datos.
 *
 * La página no le pasa nada al componente y no es un descuido: lo que hay
 * dentro es estado de sesión —qué se está buscando, en qué fila se está
 * haciendo algo— y eso no existe en el servidor. Lo único real es el
 * piloto, y ese lo lee el propio componente de `useAuth`, que ya tiene
 * la sesión confirmada en el contexto.
 */

export const metadata = {
  title: "FRIENDS — LUNAR LANDER",
  description: "Find the other pilots and talk to the ones you fly with.",
};

export default async function FriendsPage() {
  await requireUser();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 py-10 sm:px-8 sm:py-14">
      <div className="mb-8 flex items-baseline justify-between border-b border-vector-line pb-3">
        <h1 className="hud glow-text">FRIENDS</h1>
        <span className="hud text-vector-mid">CREW</span>
      </div>

      <Friends />
    </main>
  );
}