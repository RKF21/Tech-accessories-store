"use client";

import { useState } from "react";

import { authClient } from "@/lib/auth-client";

const inputClasses =
  "min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--white)] px-4 py-3 text-sm text-[var(--text)] outline-none transition focus-visible:border-[var(--blue)] focus-visible:ring-2 focus-visible:ring-[var(--blue)]/20";

/** Second sign-in step: a code from the authenticator app, or a one-time backup code. */
export default function TwoFactorChallenge({ onVerified }: { onVerified: () => void }) {
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const value = code.replace(/\s+/g, "");
    if (!useBackup && !/^\d{6}$/.test(value)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    if (useBackup && value.length < 6) {
      setError("Enter one of your backup codes.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = useBackup
        ? await authClient.twoFactor.verifyBackupCode({ code: value })
        : await authClient.twoFactor.verifyTotp({ code: value });

      if (result.error) {
        setError(
          result.error.status === 429
            ? "Too many attempts. Please wait a minute and try again."
            : "That code didn't work. Check it and try again.",
        );
        return;
      }
      onVerified();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <p className="eyebrow mb-3">TWO-STEP VERIFICATION</p>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Enter your code.
      </h1>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
        {useBackup
          ? "Enter one of the backup codes you saved. Each code works once."
          : "Open your authenticator app and enter the 6-digit code for NEXORA."}
      </p>

      <form className="mt-8 grid gap-5" onSubmit={submit} noValidate>
        <label className="grid gap-2 text-sm font-medium">
          {useBackup ? "Backup code" : "Authentication code"}
          <input
            className={inputClasses}
            inputMode={useBackup ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoFocus
            maxLength={useBackup ? 32 : 7}
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>

        {error && (
          <p className="text-sm leading-5 text-red-600" role="alert">
            {error}
          </p>
        )}

        <button
          className="button button-primary w-full disabled:cursor-wait disabled:opacity-60"
          type="submit"
          disabled={loading}
        >
          {loading ? "Checking…" : "Verify and sign in"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => {
          setUseBackup((value) => !value);
          setCode("");
          setError("");
        }}
        className="mt-5 text-sm font-medium text-[var(--blue)] hover:underline"
      >
        {useBackup ? "Use my authenticator app instead" : "Use a backup code instead"}
      </button>
    </>
  );
}
