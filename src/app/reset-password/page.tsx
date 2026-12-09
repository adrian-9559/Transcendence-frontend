import { ResetForm } from "@/components/auth/reset-form";

/**
 * Callback de recuperación + contraseña nueva.
 *
 * Server Component sin `searchParams`: el token no viaja en la query
 * sino en el fragmento (`#access_token=…`), que el servidor nunca ve.
 * Lo lee `ResetForm` en el cliente y lo limpia de la URL.
 */
export default function ResetPasswordPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12 sm:px-8 sm:py-16">
      <ResetForm />
    </main>
  );
}
