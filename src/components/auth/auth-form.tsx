"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { authClient } from "@/lib/auth-client";
import { notifyCartSessionChanged } from "@/components/store/cart-provider";
import { signInSchema, signUpSchema } from "@/lib/auth-validation";
import TwoFactorChallenge from "./two-factor-challenge";

type AuthMode = "sign-in" | "sign-up";

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const searchParams = useSearchParams();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [challenge, setChallenge] = useState(false);
  const submittingRef = useRef(false);

  const isSignUp = mode === "sign-up";

  function finishSignIn() {
    // Authentication must not be blocked by guest-cart synchronization.
    // CartProvider owns the idempotent merge and keeps guest storage until
    // the server confirms that merge, so a temporary merge error cannot
    // leave an already-signed-in customer stuck on the sign-in screen.
    notifyCartSessionChanged();

    const requestedNext = searchParams.get("next");
    const destination =
      requestedNext?.startsWith("/") &&
      !requestedNext.startsWith("//") &&
      !requestedNext.includes("\\")
        ? requestedNext
        : "/account";

    window.location.replace(destination);
  }

  async function handleSubmit(
    event: Parameters<NonNullable<React.ComponentProps<"form">["onSubmit"]>>[0],
  ) {
    event.preventDefault();

    // State updates are asynchronous. The ref closes the small window in
    // which two rapid submissions could start before the disabled button renders.
    if (submittingRef.current) return;

    setError("");
    setNotice("");

    const parsed = isSignUp
      ? signUpSchema.safeParse({ name, email, password })
      : signInSchema.safeParse({ email, password });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the information you entered.");
      return;
    }

    const normalizedEmail = parsed.data.email;

    submittingRef.current = true;
    setLoading(true);
    let navigating = false;

    try {
      const result = isSignUp
        ? await authClient.signUp.email({
            name: name.trim(),
            email: normalizedEmail,
            password,
          })
        : await authClient.signIn.email({
            email: normalizedEmail,
            password,
          });

      if (result.error) {
        if (result.error.code === "EMAIL_NOT_VERIFIED") {
          setError(
            "Your email address is not verified yet. If the password was correct, a new verification link has been sent. Check your inbox and spam folder, open the link, then sign in again.",
          );
        } else if (result.error.status === 429) {
          setError("Too many attempts. Please wait a minute and try again.");
        } else {
          setError(result.error.message || "Authentication failed.");
        }
        return;
      }

      if (isSignUp) {
        setNotice(
          "If this email can be registered, a verification link will be sent. If you already have an account, sign in instead. Check your inbox and spam folder if you are creating a new account.",
        );
        return;
      }

      if ((result.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        // Password accepted; the second factor is still required.
        setChallenge(true);
        return;
      }

      navigating = true;
      finishSignIn();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      if (!navigating) {
        submittingRef.current = false;
        setLoading(false);
      }
    }
  }

  const inputClasses =
    "min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--white)] px-4 py-3 text-sm text-[var(--text)] outline-none transition focus-visible:border-[var(--blue)] focus-visible:ring-2 focus-visible:ring-[var(--blue)]/20";

  return (
    <main
      id="main-content"
      className="grid min-h-[calc(100svh-176px)] place-items-center bg-[radial-gradient(ellipse_at_top,var(--white),var(--surface)_65%)] px-5 py-12"
    >
      <section className="w-full max-w-[460px] rounded-3xl border border-[var(--border)] bg-[var(--white)] p-6 shadow-xl shadow-black/5 sm:p-10">
        <Link href="/" className="brand mb-10 inline-flex">
          <span className="brand-mark">N</span>
          <span>
            NEXORA<span className="brand-period">.</span>
          </span>
        </Link>

        {challenge ? (
          <TwoFactorChallenge onVerified={finishSignIn} />
        ) : (
          <>
            <p className="eyebrow mb-3">
              {isSignUp ? "CREATE YOUR ACCOUNT" : "WELCOME BACK"}
            </p>

            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {isSignUp ? "Join NEXORA." : "Sign in."}
            </h1>

            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
              {isSignUp
                ? "Create an account to manage your profile and keep your shopping connected."
                : "Sign in to access your NEXORA account."}
            </p>

            <form className="mt-8 grid gap-5" onSubmit={handleSubmit}>
              {isSignUp && (
                <label className="grid gap-2 text-sm font-medium">
                  Full name
                  <input
                    className={inputClasses}
                    autoComplete="name"
                    maxLength={80}
                    required
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
              )}

              <label className="grid gap-2 text-sm font-medium">
                Email address
                <input
                  className={inputClasses}
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>

              <label className="grid gap-2 text-sm font-medium">
                Password
                <input
                  className={inputClasses}
                  type="password"
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  minLength={8}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>

              {error && (
                <p
                  className="text-sm leading-5 text-red-600"
                  role="alert"
                  aria-live="polite"
                >
                  {error}
                </p>
              )}

              {notice && (
                <p
                  className="text-sm leading-5 text-green-700"
                  role="status"
                  aria-live="polite"
                >
                  {notice}
                </p>
              )}

              <button
                className="button button-primary mt-1 w-full disabled:cursor-wait disabled:opacity-60"
                type="submit"
                disabled={loading}
              >
                {loading ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
              </button>
            </form>

            {!isSignUp && (
              <Link
                href="/forgot-password"
                className="mt-4 inline-block text-sm font-medium text-[var(--blue)] hover:underline"
              >
                Forgot your password?
              </Link>
            )}

            <p className="mt-7 text-center text-sm text-[var(--muted)]">
              {isSignUp ? "Already have an account?" : "New to NEXORA?"}{" "}
              <Link
                className="font-semibold text-[var(--blue)] hover:underline"
                href={isSignUp ? "/sign-in" : "/sign-up"}
              >
                {isSignUp ? "Sign in" : "Create an account"}
              </Link>
            </p>

            <Link
              href="/products"
              className="mt-6 inline-block text-sm text-[var(--muted)] transition hover:text-[var(--text)]"
            >
              ← Continue shopping
            </Link>
          </>
        )}
      </section>
    </main>
  );
}
