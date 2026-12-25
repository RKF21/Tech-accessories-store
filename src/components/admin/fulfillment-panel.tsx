"use client";

import { useActionState } from "react";

import { changeFulfillmentAction } from "@/app/admin/order-actions";
import { INITIAL_FORM_STATE } from "@/lib/action-result";
import { TRANSITION_ACTION_LABELS } from "@/lib/order-transitions";
import type { FulfillmentStatus } from "@/generated/prisma/enums";

import { FormMessage, useKeepFormSubmit } from "./form-bits";
import { inputClass } from "./ui";

export default function FulfillmentPanel({
  orderId,
  next,
}: {
  orderId: string;
  next: readonly FulfillmentStatus[];
}) {
  const [state, formAction, pending] = useActionState(
    changeFulfillmentAction,
    INITIAL_FORM_STATE,
  );
  const { formRef, onSubmit } = useKeepFormSubmit(formAction, {
    resetOn: state,
    confirm: (data) =>
      data.get("to") === "CANCELLED"
        ? "Cancel this order? Reserved stock will be returned and the customer's order will show as cancelled."
        : null,
  });

  if (next.length === 0 && state.status === "idle") {
    return (
      <p className="text-sm text-[var(--muted)]">
        This order is finished. No further changes are possible.
      </p>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="grid gap-4">
      <input type="hidden" name="orderId" value={orderId} />
      <div>
        <label htmlFor="note" className="text-sm font-medium">
          Note{" "}
          <span className="font-normal text-[var(--muted)]">
            (required to cancel; saved in the audit log)
          </span>
        </label>
        <input id="note" name="note" maxLength={300} className={inputClass} />
      </div>
      <div className="flex flex-wrap gap-2">
        {next.map((status) => (
          <button
            key={status}
            type="submit"
            name="to"
            value={status}
            disabled={pending}
            className={
              status === "CANCELLED" || status === "DELIVERY_FAILED"
                ? "button button-secondary !border-red-300 !text-red-700"
                : "button button-primary"
            }
          >
            {TRANSITION_ACTION_LABELS[status]}
          </button>
        ))}
      </div>
      <FormMessage state={state} />
    </form>
  );
}
