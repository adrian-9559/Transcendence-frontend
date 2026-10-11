import { redirect } from "next/navigation";

/**
 * La sección de logros vive en el perfil (`/profile#achievements`).
 *
 * Esta ruta solo redirige para no romper enlaces guardados: el dock ya
 * no enlaza aquí.
 */
export default function AchievementsPage() {
  redirect("/profile#achievements");
}
