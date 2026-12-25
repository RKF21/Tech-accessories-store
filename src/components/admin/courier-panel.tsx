"use client";

import { useState, useTransition } from "react";

import { bookCourierAction, cancelCourierAction } from "@/app/admin/courier-actions";
import type { FormState } from "@/lib/action-result";

import { FormMessage } from "./form-bits";

export default function CourierPanel({
  orderId,
  providerLabel,
  shipment,
  canBook,
  hint,
}: {
  orderId: string;
  providerLabel: string;
  shipment: { trackingCode: string | null; status: string } | null;
  canBook: boolean;
  hint: string;
}) {
  const [state, setState] = useState<FormState | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (action: (id: string) => Promise<FormState>, confirmation?: string) => {
    if (confirmation && !window.confirm(confirmation)) return;
    startTransition(async () => setState(await action(orderId)));
  };

  return (
    <div className="grid gap-3 text-sm">
      {shipment?.status === "BOOKED" ? (
        <>
          <p>
            <strong>{providerLabel}</strong> booked.
            <br />
            Tracking code:{" "}
            <span className="font-mono font-semibold">{shipment.trackingCode}</span>
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(cancelCourierAction, "Cancel this courier booking?")}
            className="w-fit text-left text-red-700 underline disabled:opacity-50"
          >
            Cancel booking
          </button>
        </>
      ) : canBook ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(bookCourierAction)}
          className="button button-primary w-fit"
        >
          {pending ? "Booking…" : `Book ${providerLabel}`}
        </button>
      ) : (
        <p className="text-[var(--muted)]">{hint}</p>
      )}
      {state && <FormMessage state={state} />}
    </div>
  );
}
