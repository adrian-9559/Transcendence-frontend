import { ForgotForm } from "@/components/auth/forgot-form";

/**
 * Pantalla "he olvidado mi contraseña".
 *
 * Server Component sin `searchParams`: no necesita el `next` del proxy.
 * La protección guest-only la pone el proxy, igual que en `/signin`.
 */
export default function ForgotPasswordPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12 sm:px-8 sm:py-16">
      <ForgotForm />
    </main>
  );
}
