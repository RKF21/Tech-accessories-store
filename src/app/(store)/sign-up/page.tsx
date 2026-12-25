import AuthForm from "@/components/auth/auth-form";
import { Suspense } from "react";

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <main
          id="main-content"
          className="section-shell grid min-h-[60svh] place-items-center py-16"
        >
          Loading…
        </main>
      }
    >
      <AuthForm mode="sign-up" />
    </Suspense>
  );
}
