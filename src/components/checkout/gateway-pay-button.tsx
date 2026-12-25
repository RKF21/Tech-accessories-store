"use client";

import { useState, useTransition } from "react";

import { startGatewayPaymentAction } from "@/app/checkout-actions";
import { formatMoney } from "@/lib/demo-products";

// Keys match the `?gateway=` value our return routes add: fail, cancel, problem.
const MESSAGES: Record<string, string> = {
  fail: "The payment did not go through. You have not been charged. You can try again below.",
  cancel: "You cancelled the payment. Your order is still waiting; you can pay below.",
  problem:
    "We could not confirm your payment. If money left your account, please contact us with your order number before trying again.",
};

export default function GatewayPayButton({
  orderId,
  orderNumber,
  totalTk,
  testMode,
  gatewayResult,
}: {
  orderId: string;
  orderNumber: string;
  totalTk: number;
  testMode: boolean;
  gatewayResult?: string;
}) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const notice = gatewayResult ? MESSAGES[gatewayResult] : undefined;

  function pay() {
    setError("");
    startTransition(async () => {
      try {
        const result = await startGatewayPaymentAction(orderId);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        window.location.assign(result.data.url);
      } catch {
        setError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <section className="mx-auto w-full max-w-xl rounded-3xl border border-[var(--border)] bg-white p-8 shadow-lg shadow-black/5">
      <p className="eyebrow">PAY ONLINE</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">
        Complete your payment
      </h1>
      <p className="mt-2 text-[var(--muted)]">
        Order {orderNumber} ·{" "}
        <strong className="text-[var(--text)]">{formatMoney(totalTk)}</strong>
      </p>

      {testMode && (
        <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          <strong>Test mode.</strong> This store is connected to the SSLCOMMERZ sandbox.
          Use the test cards or wallets shown on the payment page. No real money is
          charged.
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-5 rounded-xl bg-red-50 p-4 text-sm leading-6 text-red-900"
        >
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-5 text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={pay}
        disabled={pending}
        className="button button-primary mt-6 w-full disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Opening the payment page…" : `Pay ${formatMoney(totalTk)}`}
      </button>
      <p className="mt-4 text-xs leading-5 text-[var(--muted)]">
        You will be taken to SSLCOMMERZ to pay with a card or mobile banking. Your order
        is held for you for a short time while you pay.
      </p>
    </section>
  );
}
