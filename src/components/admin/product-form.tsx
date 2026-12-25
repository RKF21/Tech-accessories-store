"use client";

import Link from "next/link";
import { useActionState } from "react";

import { saveProduct } from "@/app/admin/product-actions";
import { INITIAL_FORM_STATE } from "@/lib/action-result";
import { PRODUCT_STATUSES } from "@/lib/product-validation";

import { FieldMessage, FormMessage, useKeepFormSubmit } from "./form-bits";
import { inputClass } from "./ui";

export type ProductFormValues = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  summary: string | null;
  description: string;
  priceTk: number;
  compareAtPriceTk: number | null;
  stockQuantity: number;
  status: (typeof PRODUCT_STATUSES)[number];
  isFeatured: boolean;
  categoryId: string;
};

const STATUS_LABELS = {
  DRAFT: "Draft (hidden from the store)",
  ACTIVE: "Active (visible and purchasable)",
  ARCHIVED: "Archived (hidden, kept for order history)",
} as const;

function Field({
  name,
  label,
  error,
  hint,
  children,
}: {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-[var(--muted)]">{hint}</p>}
      <FieldMessage id={`${name}-error`} message={error} />
    </div>
  );
}

export default function ProductForm({
  categories,
  product,
}: {
  categories: { id: string; name: string; isActive: boolean }[];
  product?: ProductFormValues;
}) {
  const [state, formAction, pending] = useActionState(saveProduct, INITIAL_FORM_STATE);
  const { onSubmit } = useKeepFormSubmit(formAction);
  const errors = state.fieldErrors;
  const isEdit = Boolean(product);

  const aria = (name: string) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      {product && <input type="hidden" name="id" value={product.id} />}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label="Name" error={errors.name}>
          <input
            id="name"
            name="name"
            required
            maxLength={120}
            defaultValue={product?.name}
            className={inputClass}
            {...aria("name")}
          />
        </Field>
        <Field
          name="slug"
          label="URL slug"
          error={errors.slug}
          hint="Leave empty to generate it from the name. Changing it changes the product's web address."
        >
          <input
            id="slug"
            name="slug"
            maxLength={100}
            defaultValue={product?.slug}
            className={inputClass}
            {...aria("slug")}
          />
        </Field>
        <Field
          name="sku"
          label="SKU"
          error={errors.sku}
          hint="Letters, numbers and hyphens."
        >
          <input
            id="sku"
            name="sku"
            required
            maxLength={40}
            defaultValue={product?.sku}
            className={inputClass}
            {...aria("sku")}
          />
        </Field>
        <Field
          name="categoryId"
          label="Category"
          error={errors.categoryId}
          hint="Archived categories cannot be assigned to new products."
        >
          <select
            id="categoryId"
            name="categoryId"
            required
            defaultValue={product?.categoryId ?? ""}
            className={inputClass}
            {...aria("categoryId")}
          >
            <option value="" disabled>
              Choose a category
            </option>
            {categories.map((category) => (
              <option
                key={category.id}
                value={category.id}
                disabled={!category.isActive && category.id !== product?.categoryId}
              >
                {category.name}
                {category.isActive ? "" : " (archived)"}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field name="priceTk" label="Price (৳)" error={errors.priceTk}>
          <input
            id="priceTk"
            name="priceTk"
            inputMode="numeric"
            required
            defaultValue={product?.priceTk}
            className={inputClass}
            {...aria("priceTk")}
          />
        </Field>
        <Field
          name="compareAtPriceTk"
          label="Compare-at price (৳)"
          error={errors.compareAtPriceTk}
          hint="Optional. Shown struck through."
        >
          <input
            id="compareAtPriceTk"
            name="compareAtPriceTk"
            inputMode="numeric"
            defaultValue={product?.compareAtPriceTk ?? ""}
            className={inputClass}
            {...aria("compareAtPriceTk")}
          />
        </Field>
        {isEdit ? (
          <Field
            name="stock"
            label="Stock"
            hint="Change stock from the Inventory page so every change is logged."
          >
            <input
              id="stock"
              value={product?.stockQuantity}
              disabled
              readOnly
              className={inputClass}
            />
            <Link
              href={`/admin/inventory?q=${encodeURIComponent(product?.sku ?? "")}`}
              className="mt-1.5 inline-block text-xs text-[var(--blue)] underline"
            >
              Adjust stock
            </Link>
          </Field>
        ) : (
          <Field name="stockQuantity" label="Opening stock" error={errors.stockQuantity}>
            <input
              id="stockQuantity"
              name="stockQuantity"
              inputMode="numeric"
              required
              defaultValue="0"
              className={inputClass}
              {...aria("stockQuantity")}
            />
          </Field>
        )}
      </div>

      <Field
        name="summary"
        label="Short summary"
        error={errors.summary}
        hint="Optional. Used on product cards and search results."
      >
        <input
          id="summary"
          name="summary"
          maxLength={200}
          defaultValue={product?.summary ?? ""}
          className={inputClass}
          {...aria("summary")}
        />
      </Field>

      <Field name="description" label="Description" error={errors.description}>
        <textarea
          id="description"
          name="description"
          required
          rows={6}
          maxLength={5000}
          defaultValue={product?.description}
          className={inputClass}
          {...aria("description")}
        />
      </Field>

      <div className="grid items-end gap-5 sm:grid-cols-2">
        <Field name="status" label="Status" error={errors.status}>
          <select
            id="status"
            name="status"
            defaultValue={product?.status ?? "DRAFT"}
            className={inputClass}
            {...aria("status")}
          >
            {PRODUCT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-2.5 pb-2.5 text-sm">
          <input
            type="checkbox"
            name="isFeatured"
            defaultChecked={product?.isFeatured}
            className="size-4"
          />
          Feature on the home page
        </label>
      </div>

      <FormMessage state={state} />

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className="button button-primary">
          {pending ? "Saving…" : isEdit ? "Save changes" : "Create product"}
        </button>
        <Link href="/admin/products" className="button button-secondary">
          Back to products
        </Link>
      </div>
    </form>
  );
}
