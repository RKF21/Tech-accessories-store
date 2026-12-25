"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { confirmCodOtpAction, resendCodOtpAction } from "@/app/checkout-actions";

export default function OtpConfirm({
  orderId,
  orderNumber,
  maskedPhone,
  demoCode,
  attemptsLeft,
  sendsLeft,
}: {
  orderId: string;
  orderNumber: string;
  maskedPhone: string;
  demoCode: string | null;
  attemptsLeft: number;
  sendsLeft: number;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [pending, startTransition] = useTransition();
  const locked = attemptsLeft === 0;

  const show = (text: string, error: boolean) => {
    setMessage(text);
    setIsError(error);
  };

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await confirmCodOtpAction({ orderId, code });
        if (!result.ok) return show(result.message, true);
        if (result.data.kind === "confirmed") {
          router.push(
            `/checkout/success?order=${encodeURIComponent(result.data.orderNumber)}`,
          );
        } else if (result.data.kind === "wrong_code") {
          show(
            `That code is not right. ${result.data.attemptsLeft} attempt(s) left.`,
            true,
          );
          setCode("");
        } else {
          show("Too many wrong codes. Ask for a new code, or contact us.", true);
          router.refresh();
        }
      } catch {
        show("We couldn't reach the server. Check your connection and try again.", true);
      }
    });
  }

  function resend() {
    startTransition(async () => {
      const result = await resendCodOtpAction(orderId);
      if (!result.ok) return show(result.message, true);
      setCode("");
      show("A new code has been sent.", false);
      router.refresh();
    });
  }

  return (
    <section className="mx-auto w-full max-w-xl rounded-3xl border border-[var(--border)] bg-white p-8 shadow-lg shadow-black/5">
      <p className="eyebrow">CONFIRM YOUR ORDER</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">
        Enter the code we sent you
      </h1>
      <p className="mt-2 text-[var(--muted)]">
        Order {orderNumber}. We sent a 6-digit code to <strong>{maskedPhone}</strong>.
        Your order is held for a short time while you confirm.
      </p>

      {demoCode && (
        <p className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          <strong>Demo mode.</strong> A live store sends this code by SMS. Here it is
          shown on screen:{" "}
          <span className="font-mono text-lg font-bold tracking-widest">{demoCode}</span>
        </p>
      )}

      <form onSubmit={submit} noValidate className="mt-6 grid gap-4">
        <label className="grid gap-2 text-sm font-medium">
          Confirmation code
          <input
            className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 font-mono text-lg tracking-widest outline-none focus-visible:border-[var(--blue)] focus-visible:ring-2 focus-visible:ring-[var(--blue)]/20"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            disabled={locked}
          />
        </label>
        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={`text-sm ${isError ? "text-red-700" : "text-emerald-700"}`}
          >
            {message}
          </p>
        )}
        <button
          type="submit"
          className="button button-primary w-full disabled:opacity-60"
          disabled={pending || locked || code.length < 6}
        >
          {pending ? "Checking…" : "Confirm order"}
        </button>
      </form>

      <p className="mt-5 text-sm text-[var(--muted)]">
        Didn&apos;t get it?{" "}
        <button
          type="button"
          onClick={resend}
          disabled={pending || sendsLeft === 0}
          className="font-medium text-[var(--blue)] underline disabled:no-underline disabled:opacity-50"
        >
          Send a new code
        </button>{" "}
        {sendsLeft === 0 ? "(no resends left)" : `(${sendsLeft} left)`}
      </p>
    </section>
  );
}
