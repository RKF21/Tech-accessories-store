"use client";

import { useEffect, useRef, useTransition } from "react";

import type { FormState } from "@/lib/action-result";

/**
 * Submit through `useActionState` without React 19's automatic form reset, so
 * a failed save keeps everything the administrator typed.
 */
export function useKeepFormSubmit(
  formAction: (payload: FormData) => void,
  options: { resetOn?: FormState; confirm?: (data: FormData) => string | null } = {},
) {
  const formRef = useRef<HTMLFormElement>(null);
  const [, startTransition] = useTransition();

  // Optionally clear the form after a successful save (e.g. stock adjustments).
  const { resetOn } = options;
  useEffect(() => {
    if (resetOn?.status === "success") formRef.current?.reset();
  }, [resetOn]);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter);
    const warning = options.confirm?.(data);
    if (warning && !window.confirm(warning)) return;
    startTransition(() => formAction(data));
  }

  return { formRef, onSubmit };
}

export function FieldMessage({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-xs text-red-700">
      {message}
    </p>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (state.status === "idle" || !state.message) return null;
  const isError = state.status === "error";
  return (
    <p
      role={isError ? "alert" : "status"}
      className={`rounded-xl px-4 py-3 text-sm ${
        isError ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"
      }`}
    >
      {state.message}
    </p>
  );
}
