import { ProfileEditor } from "@/components/profile/profile-editor";
import { serverLocale, serverT } from "@/lib/i18n-server";
import { PageShell } from "@/components/layout/page-shell";
import { requireUser } from "@/lib/dal";

export async function generateMetadata() {
  const t = serverT(await serverLocale());
  return {
    title: `${t("profile.editProfile")} — LUNAR LANDER`,
  };
}

export default async function EditProfilePage() {
  const t = serverT(await serverLocale());
  const user = await requireUser();

  return (
    <PageShell className="flex-none pb-4 sm:pb-6">
      <h1 className="hud mb-4 text-vector !text-[1.5rem] sm:!text-[1.85rem]">
        {t("profile.editProfile")}
      </h1>
      <ProfileEditor user={user} forceEditing />
    </PageShell>
  );
}
