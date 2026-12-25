"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { simulatePayment } from "@/app/checkout-actions";
import { notifyCartSessionChanged } from "@/components/store/cart-provider";

type Outcome = "success" | "failure" | "cancel";

export default function PaymentSimulator({
  orderId,
  orderNumber,
  totalTk,
}: {
  orderId: string;
  orderNumber: string;
  totalTk: number;
}) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  const requestKeyRef = useRef<string | null>(null);

  function pay(outcome: Outcome) {
    setError("");
    const requestKey = requestKeyRef.current ?? crypto.randomUUID();
    requestKeyRef.current = requestKey;

    start(async () => {
      let response: Awaited<ReturnType<typeof simulatePayment>>;
      try {
        response = await simulatePayment({ orderId, outcome, requestKey });
      } catch {
        // Network failure: keep the key so a retry replays the same attempt.
        setError("We couldn't reach the server. Check your connection and retry.");
        return;
      }

      if (!response.ok) {
        // Keep the same key after an error: a retry replays this attempt
        // instead of creating another state transition.
        setError(response.message);
        return;
      }

      requestKeyRef.current = null;
      notifyCartSessionChanged();
      const { status, orderNumber: placedNumber } = response.data;
      const encoded = encodeURIComponent(placedNumber);

      if (status === "CONFIRMED") {
        router.push(`/checkout/success?order=${encoded}`);
      } else if (status === "CANCELLED") {
        router.push(`/checkout/cancel?order=${encoded}`);
      } else {
        setError(
          "The simulated payment failed. Your order remains unpaid; you can retry or cancel it here.",
        );
      }
    });
  }

  return (
    <section className="mx-auto max-w-2xl rounded-3xl border border-[var(--border)] bg-white p-7 sm:p-10">
      <p className="eyebrow">SIMULATED PAYMENT</p>
      <h1 className="mt-2 text-3xl font-semibold">Complete test payment</h1>
      <p className="mt-3 text-sm text-[var(--muted)]">Order {orderNumber}</p>
      <p className="mt-6 text-4xl font-semibold">
        ৳{new Intl.NumberFormat("en-BD").format(totalTk)}
      </p>
      <p className="mt-3 rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-950">
        Development-only simulator. No card details are requested and no real money is
        charged. Choose an outcome to test the order lifecycle. Unpaid stock reservations
        expire after 30 minutes.
      </p>
      {error && (
        <p role="alert" aria-live="assertive" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="mt-7 grid gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => pay("success")}
          className="button button-primary w-full"
        >
          {busy ? "Processing…" : "Simulate successful payment"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => pay("failure")}
          className="button w-full border border-[var(--border)] bg-white"
        >
          Simulate failed payment
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => pay("cancel")}
          className="button w-full border border-[var(--border)] bg-white"
        >
          Cancel order and release stock
        </button>
      </div>
    </section>
  );
}
