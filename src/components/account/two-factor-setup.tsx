"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import QRCode from "qrcode";

import { authClient } from "@/lib/auth-client";

const inputClasses =
  "min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--white)] px-4 py-3 text-sm outline-none transition focus-visible:border-[var(--blue)] focus-visible:ring-2 focus-visible:ring-[var(--blue)]/20";

type Enrollment = { qr: string; secret: string; backupCodes: string[] };

function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
      <h3 className="font-semibold">Save your backup codes</h3>
      <p className="mt-1 text-sm leading-6">
        Each code works once if you lose your phone. Store them somewhere safe, such as a
        password manager. They will not be shown again.
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm">
        {codes.map((code) => (
          <li key={code} className="rounded-lg bg-white px-3 py-1.5">
            {code}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="mt-3 text-sm font-medium text-[var(--blue)] underline"
        onClick={() => navigator.clipboard?.writeText(codes.join("\n"))}
      >
        Copy codes
      </button>
    </div>
  );
}

export default function TwoFactorSetup({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [freshCodes, setFreshCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await task();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const failure = (status?: number) =>
    status === 429
      ? "Too many attempts. Please wait a minute and try again."
      : "That didn't work. Check your password or code and try again.";

  const start = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await authClient.twoFactor.enable({ password });
      if (result.error || !result.data) return setError(failure(result.error?.status));
      if (result.data.method !== "totp")
        return setError("Authenticator apps are not available right now.");
      const { totpURI, backupCodes } = result.data;
      setEnrollment({
        qr: await QRCode.toDataURL(totpURI, { margin: 1, width: 220 }),
        secret: new URL(totpURI).searchParams.get("secret") ?? "",
        backupCodes,
      });
      setPassword("");
    });
  };

  const confirm = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await authClient.twoFactor.verifyTotp({
        code: code.replace(/\s+/g, ""),
      });
      if (result.error) return setError(failure(result.error.status));
      setEnrollment(null);
      setCode("");
      setNotice("Two-step verification is now on.");
      router.refresh();
    });
  };

  const regenerate = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await authClient.twoFactor.generateBackupCodes({ password });
      if (result.error || !result.data) return setError(failure(result.error?.status));
      setFreshCodes(result.data.backupCodes);
      setPassword("");
    });
  };

  const turnOff = () => {
    if (
      !window.confirm(
        "Turn off two-step verification? Administrators lose admin access until it is back on.",
      )
    )
      return;
    void run(async () => {
      const result = await authClient.twoFactor.disable({ password });
      if (result.error) return setError(failure(result.error.status));
      setPassword("");
      setNotice("Two-step verification is off.");
      router.refresh();
    });
  };

  const passwordField = (
    <label className="grid gap-2 text-sm font-medium">
      Confirm your password
      <input
        className={inputClasses}
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
    </label>
  );

  const messages = (
    <>
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm text-green-700" role="status">
          {notice}
        </p>
      )}
    </>
  );

  if (enrollment) {
    return (
      <div className="grid gap-6">
        <div>
          <h3 className="font-semibold">1. Scan with your authenticator app</h3>
          <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
            Use Google Authenticator, Microsoft Authenticator, Authy or any TOTP app.
          </p>
          {/* A data: URL cannot go through next/image; it is a QR code generated in this browser. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={enrollment.qr}
            alt="QR code for your authenticator app"
            width={220}
            height={220}
            className="mt-3 rounded-xl border border-[var(--border)]"
          />
          <p className="mt-3 text-sm">
            Can&apos;t scan? Enter this key manually:{" "}
            <code className="rounded bg-[var(--surface)] px-2 py-1 font-mono text-xs break-all">
              {enrollment.secret}
            </code>
          </p>
        </div>

        <BackupCodes codes={enrollment.backupCodes} />

        <form onSubmit={confirm} className="grid gap-4" noValidate>
          <h3 className="font-semibold">2. Enter the 6-digit code to finish</h3>
          <label className="grid gap-2 text-sm font-medium">
            Authentication code
            <input
              className={inputClasses}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          {messages}
          <button className="button button-primary w-fit" type="submit" disabled={busy}>
            {busy ? "Checking…" : "Turn on two-step verification"}
          </button>
        </form>
      </div>
    );
  }

  if (enabled) {
    return (
      <div className="grid gap-6">
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Two-step verification is <strong>on</strong> for your account.
        </p>
        {freshCodes && <BackupCodes codes={freshCodes} />}
        <form onSubmit={regenerate} className="grid max-w-md gap-4" noValidate>
          {passwordField}
          {messages}
          <div className="flex flex-wrap gap-3">
            <button
              className="button button-secondary"
              type="submit"
              disabled={busy || !password}
            >
              New backup codes
            </button>
            <button
              className="button button-secondary !border-red-300 !text-red-700"
              type="button"
              disabled={busy || !password}
              onClick={turnOff}
            >
              Turn off
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <form onSubmit={start} className="grid max-w-md gap-4" noValidate>
      <p className="text-sm leading-6 text-[var(--muted)]">
        Add a second step to signing in: a code from an app on your phone. Even if someone
        learns your password, they cannot sign in without it.
      </p>
      {passwordField}
      {messages}
      <button
        className="button button-primary w-fit"
        type="submit"
        disabled={busy || !password}
      >
        {busy ? "Preparing…" : "Set up two-step verification"}
      </button>
    </form>
  );
}
