import { ProfileEditor } from "@/components/profile/profile-editor";
import { requireUser } from "@/lib/dal";

export const metadata = {
  title: "EDIT PROFILE — LUNAR LANDER",
};

export default async function EditProfilePage() {
  const user = await requireUser();

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-6xl flex-1 px-3 pt-3 pb-10 sm:px-8 sm:pt-4 sm:pb-14"
    >
      <section className="wire glow-ring p-4 sm:p-8">
        <ProfileEditor user={user} forceEditing />
      </section>
    </main>
  );
}
