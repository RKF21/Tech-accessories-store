"use client";

import Link from "next/link";
import { useActionState } from "react";

import { saveCategory } from "@/app/admin/category-actions";
import { INITIAL_FORM_STATE } from "@/lib/action-result";

import { FieldMessage, FormMessage, useKeepFormSubmit } from "./form-bits";
import { inputClass } from "./ui";

export type CategoryFormValues = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
};

export default function CategoryForm({ category }: { category?: CategoryFormValues }) {
  const [state, formAction, pending] = useActionState(saveCategory, INITIAL_FORM_STATE);
  const { onSubmit } = useKeepFormSubmit(formAction);
  const errors = state.fieldErrors;

  const aria = (name: string) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {category && <input type="hidden" name="id" value={category.id} />}

      <div>
        <label htmlFor="name" className="text-sm font-medium">
          Category name
        </label>
        <input
          id="name"
          name="name"
          required
          minLength={2}
          maxLength={100}
          defaultValue={category?.name}
          className={inputClass}
          {...aria("name")}
        />
        <p className="mt-1.5 text-xs text-[var(--muted)]">
          The URL slug is generated automatically when the category is created.
        </p>
        <FieldMessage id="name-error" message={errors.name} />
      </div>

      {category && (
        <div>
          <label htmlFor="slug" className="text-sm font-medium">
            URL slug
          </label>
          <input
            id="slug"
            name="slug"
            required
            maxLength={100}
            defaultValue={category.slug}
            className={inputClass}
            {...aria("slug")}
          />
          <p className="mt-1.5 text-xs text-[var(--muted)]">
            Renaming the category does not change this automatically. Change it only when
            you intend to change the category URL.
          </p>
          <FieldMessage id="slug-error" message={errors.slug} />
        </div>
      )}

      <div>
        <label htmlFor="description" className="text-sm font-medium">
          Description <span className="font-normal text-[var(--muted)]">(optional)</span>
        </label>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={500}
          defaultValue={category?.description ?? ""}
          className={inputClass}
          {...aria("description")}
        />
        <FieldMessage id="description-error" message={errors.description} />
      </div>

      <FormMessage state={state} />

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className="button button-primary">
          {pending ? "Saving…" : category ? "Save changes" : "Create category"}
        </button>
        <Link href="/admin/categories" className="button button-secondary">
          Back to categories
        </Link>
      </div>
    </form>
  );
}
