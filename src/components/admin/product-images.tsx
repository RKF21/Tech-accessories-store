"use client";

import Image from "next/image";
import { useActionState, useState, useTransition } from "react";

import {
  deleteImageAction,
  makePrimaryImageAction,
  uploadImageAction,
} from "@/app/admin/image-actions";
import { INITIAL_FORM_STATE, type FormState } from "@/lib/action-result";
import { MAX_IMAGES_PER_PRODUCT } from "@/lib/image-validation";

import { FormMessage, useKeepFormSubmit } from "./form-bits";
import { inputClass } from "./ui";

export type AdminImage = { id: string; src: string; alt: string };

export default function ProductImages({
  productId,
  images,
  storageReady,
}: {
  productId: string;
  images: AdminImage[];
  storageReady: boolean;
}) {
  const [state, formAction, uploading] = useActionState(
    uploadImageAction,
    INITIAL_FORM_STATE,
  );
  const { formRef, onSubmit } = useKeepFormSubmit(formAction, { resetOn: state });
  const [rowState, setRowState] = useState<FormState>(INITIAL_FORM_STATE);
  const [busy, startTransition] = useTransition();

  function run(action: () => Promise<FormState>, confirmation?: string) {
    if (confirmation && !window.confirm(confirmation)) return;
    startTransition(async () => setRowState(await action()));
  }

  if (!storageReady) {
    return (
      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Image uploads are switched off until Supabase Storage is configured (see
        SETUP.md). Products without photos show a generated illustration.
      </p>
    );
  }

  return (
    <div className="grid gap-5">
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {images.map((image, index) => (
            <li key={image.id} className="grid gap-2">
              <div className="relative aspect-square overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                <Image
                  src={image.src}
                  alt={image.alt}
                  fill
                  sizes="160px"
                  className="object-cover"
                />
                {index === 0 && (
                  <span className="absolute top-2 left-2 rounded-full bg-[var(--navy)] px-2 py-0.5 text-[10px] font-semibold text-white">
                    PRIMARY
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {index !== 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => makePrimaryImageAction(image.id))}
                    className="text-[var(--blue)] underline"
                  >
                    Make primary
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(() => deleteImageAction(image.id), "Delete this image?")
                  }
                  className="text-red-700 underline"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {images.length < MAX_IMAGES_PER_PRODUCT ? (
        <form
          ref={formRef}
          onSubmit={onSubmit}
          noValidate
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <input type="hidden" name="productId" value={productId} />
          <div>
            <label htmlFor="image-file" className="text-sm font-medium">
              Image{" "}
              <span className="font-normal text-[var(--muted)]">
                (JPEG, PNG or WebP, up to 4 MB)
              </span>
            </label>
            <input
              id="image-file"
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="image-alt" className="text-sm font-medium">
              Description{" "}
              <span className="font-normal text-[var(--muted)]">
                (for screen readers)
              </span>
            </label>
            <input id="image-alt" name="alt" maxLength={160} className={inputClass} />
          </div>
          <button type="submit" disabled={uploading} className="button button-primary">
            {uploading ? "Uploading…" : "Upload"}
          </button>
        </form>
      ) : (
        <p className="text-sm text-[var(--muted)]">
          This product has the maximum of {MAX_IMAGES_PER_PRODUCT} images.
        </p>
      )}

      <FormMessage state={state.status !== "idle" ? state : rowState} />
    </div>
  );
}
