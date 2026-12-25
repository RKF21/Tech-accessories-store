import { Suspense } from "react";
import PasswordRecoveryForm from "@/components/auth/password-recovery-form";

export default function Page() {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="grid min-h-[100svh] place-items-center">
          Loading…
        </main>
      }
    >
      <PasswordRecoveryForm mode="request" />
    </Suspense>
  );
}
