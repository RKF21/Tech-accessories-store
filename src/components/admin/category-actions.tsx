"use client";

import { useState, useTransition } from "react";

import {
  deleteCategoryAction,
  setCategoryActiveAction,
} from "@/app/admin/category-actions";

export default function CategoryActions({
  categoryId,
  categoryName,
  isActive,
  productCount,
}: {
  categoryId: string;
  categoryName: string;
  isActive: boolean;
  productCount: number;
}) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function toggleActive() {
    const message = isActive
      ? `Archive “${categoryName}”? It will be hidden from customer-facing category lists.`
      : `Restore “${categoryName}” to customer-facing category lists?`;
    if (!window.confirm(message)) return;

    setError("");
    startTransition(async () => {
      const result = await setCategoryActiveAction(categoryId, !isActive);
      if (result.status === "error") setError(result.message);
    });
  }

  function remove() {
    if (productCount > 0) return;
    if (!window.confirm(`Permanently delete “${categoryName}”? This cannot be undone.`))
      return;

    setError("");
    startTransition(async () => {
      const result = await deleteCategoryAction(categoryId);
      if (result.status === "error") setError(result.message);
    });
  }

  return (
    <div className="flex min-w-44 flex-wrap justify-end gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={toggleActive}
        className="button button-secondary !px-3 !py-1.5 text-xs"
      >
        {pending ? "Saving…" : isActive ? "Archive" : "Restore"}
      </button>
      {productCount === 0 ? (
        <button
          type="button"
          disabled={pending}
          onClick={remove}
          className="button button-secondary !border-red-300 !px-3 !py-1.5 text-xs !text-red-700"
        >
          Delete
        </button>
      ) : (
        <span
          className="self-center text-xs text-[var(--muted)]"
          title="Reassign products before deleting"
        >
          In use
        </span>
      )}
      {error && (
        <p role="alert" className="w-full text-right text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
