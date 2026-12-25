"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { newPasswordSchema, passwordResetRequestSchema } from "@/lib/auth-validation";

type RecoveryMode = "request" | "reset";

const inputClass =
  "min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--white)] px-4 py-3 text-sm text-[var(--text)] outline-none transition focus-visible:border-[var(--blue)] focus-visible:ring-2 focus-visible:ring-[var(--blue)]/20";

export default function PasswordRecoveryForm({ mode }: { mode: RecoveryMode }) {
  const params = useSearchParams();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const token = params.get("token");
  const invalidToken =
    params.get("error") === "INVALID_TOKEN" ||
    params.get("error") === "INVALID_CHALLENGE";

  async function handleRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const parsed = passwordResetRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: parsed.data.email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error) {
        setError(result.error.message || "Unable to process the request. Try again.");
        return;
      }
      setNotice(
        "If an account exists for this address, a password-reset link will be sent. Check your inbox and spam folder.",
      );
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!token || invalidToken) {
      setError("This reset link is invalid or has expired. Request a new one.");
      return;
    }
    const parsed = newPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your password.");
      return;
    }
    setLoading(true);
    try {
      const result = await authClient.resetPassword({
        newPassword: parsed.data.password,
        token,
      });
      if (result.error) {
        setError(
          result.error.message ||
            "This reset link is invalid or has expired. Request a new one.",
        );
        return;
      }
      setNotice("Your password has been updated. Sign in using your new password.");
      setPassword("");
      setConfirmPassword("");
      window.setTimeout(() => router.replace("/sign-in"), 1600);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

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
        <p className="eyebrow mb-3">ACCOUNT RECOVERY</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {mode === "request" ? "Forgot password?" : "Set a new password."}
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          {mode === "request"
            ? "Enter the email address associated with your account. If it exists, we'll send a secure reset link."
            : "Choose a new password for your NEXORA account."}
        </p>
        {mode === "request" ? (
          <form className="mt-8 grid gap-5" onSubmit={handleRequest}>
            <label className="grid gap-2 text-sm font-medium">
              Email address
              <input
                className={inputClass}
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <Feedback error={error} notice={notice} />
            <button
              className="button button-primary w-full disabled:opacity-60"
              disabled={loading}
            >
              {loading ? "Sending…" : "Send reset link"}
            </button>
          </form>
        ) : (
          <form className="mt-8 grid gap-5" onSubmit={handleReset}>
            {invalidToken && (
              <p className="text-sm text-red-600" role="alert">
                This reset link is invalid or has expired. Request a new one.
              </p>
            )}
            <label className="grid gap-2 text-sm font-medium">
              New password
              <input
                className={inputClass}
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Confirm new password
              <input
                className={inputClass}
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>
            <Feedback error={error} notice={notice} />
            <button
              className="button button-primary w-full disabled:opacity-60"
              disabled={loading || !token || invalidToken}
            >
              {loading ? "Updating…" : "Update password"}
            </button>
          </form>
        )}
        <p className="mt-7 text-center text-sm text-[var(--muted)]">
          <Link
            className="font-semibold text-[var(--blue)] hover:underline"
            href="/sign-in"
          >
            Back to sign in
          </Link>
        </p>
      </section>
    </main>
  );
}

function Feedback({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error && (
        <p className="text-sm leading-5 text-red-600" role="alert" aria-live="polite">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm leading-5 text-green-700" role="status" aria-live="polite">
          {notice}
        </p>
      )}
    </>
  );
}
