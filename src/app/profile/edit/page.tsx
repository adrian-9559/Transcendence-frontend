import { ProfileEditor } from "@/components/profile/profile-editor";
import { PagePanel, PageShell } from "@/components/layout/page-shell";
import { requireUser } from "@/lib/dal";

export const metadata = {
  title: "EDIT PROFILE — LUNAR LANDER",
};

export default async function EditProfilePage() {
  const user = await requireUser();

  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <h1 className="hud mb-4 text-neon !text-[1.35rem] sm:!text-[1.65rem]">
        EDIT PROFILE
      </h1>
      <PagePanel>
        <ProfileEditor user={user} forceEditing />
      </PagePanel>
    </PageShell>
  );
}
