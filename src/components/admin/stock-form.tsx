"use client";

import { useActionState } from "react";

import { adjustStockAction } from "@/app/admin/product-actions";
import { INITIAL_FORM_STATE } from "@/lib/action-result";

import { useKeepFormSubmit } from "./form-bits";
import { inputClass } from "./ui";

export default function StockForm({
  productId,
  name,
}: {
  productId: string;
  name: string;
}) {
  const [state, formAction, pending] = useActionState(
    adjustStockAction,
    INITIAL_FORM_STATE,
  );
  const { formRef, onSubmit } = useKeepFormSubmit(formAction, { resetOn: state });
  const error =
    state.fieldErrors.delta ??
    state.fieldErrors.reason ??
    (state.status === "error" ? state.message : "");

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="flex flex-wrap items-start gap-2"
    >
      <input type="hidden" name="productId" value={productId} />
      <input
        name="delta"
        inputMode="numeric"
        placeholder="+10 / -2"
        aria-label={`Stock change for ${name}`}
        className={`${inputClass} !mt-0 w-24`}
        required
      />
      <input
        name="reason"
        placeholder="Reason"
        aria-label={`Reason for stock change of ${name}`}
        className={`${inputClass} !mt-0 w-44`}
        maxLength={200}
        required
      />
      <button
        type="submit"
        disabled={pending}
        className="button button-secondary !px-4 !py-2.5 text-sm"
      >
        {pending ? "Saving…" : "Apply"}
      </button>
      <p
        role={error ? "alert" : "status"}
        className={`basis-full text-xs ${error ? "text-red-700" : "text-emerald-700"}`}
      >
        {error || (state.status === "success" ? state.message : "")}
      </p>
    </form>
  );
}
