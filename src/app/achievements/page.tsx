import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dal";

/**
 * `/achievements` a secas son los logros de quien mira: la página vive
 * en `/achievements/[userId]` (también la de cualquier otro piloto,
 * enlazada desde el ranking) y esta ruta solo manda a la propia.
 * El id va en el segmento, no en una query: la URL se lee como una
 * ruta, no como un formulario.
 */
export default async function AchievementsPage() {
  const user = await requireUser();

  redirect(`/achievements/${user.id}`);
}
