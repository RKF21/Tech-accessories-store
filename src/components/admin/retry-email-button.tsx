"use client";

import { useState, useTransition } from "react";

import { retryEmailAction } from "@/app/admin/email-actions";

export default function RetryEmailButton({ id }: { id: string }) {
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <span>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => setMessage((await retryEmailAction(id)).message))
        }
        className="text-[var(--blue)] underline disabled:opacity-50"
      >
        {pending ? "Retrying…" : "Retry"}
      </button>
      {message && (
        <span role="status" className="ml-2 text-xs text-[var(--muted)]">
          {message}
        </span>
      )}
    </span>
  );
}
