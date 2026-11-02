import { ProfileEditor } from "@/components/profile/profile-editor";
import { PagePanel, PageShell } from "@/components/layout/page-shell";
import { requireUser } from "@/lib/dal";

export const metadata = {
  title: "EDIT PROFILE — LUNAR LANDER",
};

export default async function EditProfilePage() {
  const user = await requireUser();

  return (
    <PageShell>
      <PagePanel>
        <h1 className="hud mb-6 text-neon !text-[1.35rem] sm:!text-[1.65rem]">
          EDIT PROFILE
        </h1>
        <ProfileEditor user={user} forceEditing />
      </PagePanel>
    </PageShell>
  );
}
