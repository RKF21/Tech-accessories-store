"use client";

import { useRef, useState, useTransition } from "react";

import { deleteProductAction } from "@/app/admin/product-actions";

export type DeleteImpact = {
  orders: number;
  carts: number;
  images: number;
  stock: number;
};

export default function DeleteProductButton({
  productId,
  productName,
  status,
  impact,
}: {
  productId: string;
  productName: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  impact: DeleteImpact;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  if (status !== "ARCHIVED") {
    return (
      <p className="text-sm leading-6 text-[var(--muted)]">
        To delete this product permanently, first set its status to{" "}
        <strong>Archived</strong> and save. Archiving already hides it from the store and
        keeps it recoverable.
      </p>
    );
  }

  function confirmDelete() {
    setError("");
    startTransition(async () => {
      // On success the action redirects to the product list, so only a refusal returns here.
      const result = await deleteProductAction(productId);
      if (result.status === "error") setError(result.message);
    });
  }

  return (
    <>
      <p className="max-w-2xl text-sm leading-6 text-[var(--muted)]">
        Deleting removes this product for good. It cannot be undone. If you only want it
        gone from the store, leave it archived.
      </p>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="button button-secondary mt-4 !border-red-300 !text-red-700"
      >
        Delete permanently…
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="delete-title"
        onClose={() => setError("")}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-[var(--border)] bg-white p-6 text-[var(--text)] shadow-2xl backdrop:bg-black/50"
      >
        <h2 id="delete-title" className="text-xl font-semibold">
          Delete “{productName}” permanently?
        </h2>

        <div className="mt-4 grid gap-3 rounded-xl bg-red-50 p-4 text-sm leading-6 text-red-900">
          <p className="font-semibold">Please read before you continue:</p>
          <ul className="grid list-disc gap-2 pl-5">
            <li>This cannot be undone.</li>
            {impact.orders > 0 ? (
              <li>
                <strong>
                  {impact.orders} past order{impact.orders === 1 ? "" : "s"}
                </strong>{" "}
                contain{impact.orders === 1 ? "s" : ""} this product. Their history keeps
                its name, price and quantity, but those orders can no longer link back to
                this product, and cancelling one of them cannot return stock to it.
              </li>
            ) : (
              <li>No order has ever contained this product.</li>
            )}
            {impact.carts > 0 && (
              <li>
                It will be removed from {impact.carts} customer cart
                {impact.carts === 1 ? "" : "s"}.
              </li>
            )}
            {impact.images > 0 && (
              <li>
                {impact.images} image{impact.images === 1 ? "" : "s"} will be deleted.
              </li>
            )}
            {impact.stock > 0 && (
              <li>Its stock record ({impact.stock} units) will be removed.</li>
            )}
            <li>The deletion is written to the audit log with your email.</li>
          </ul>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            autoFocus
            disabled={pending}
            onClick={() => dialogRef.current?.close()}
            className="button button-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={confirmDelete}
            className="button !bg-red-700 !text-white"
          >
            {pending ? "Deleting…" : "Yes, delete permanently"}
          </button>
        </div>
      </dialog>
    </>
  );
}
