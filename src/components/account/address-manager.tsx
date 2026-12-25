"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { createSavedAddress, deleteSavedAddress } from "@/app/address-actions";
import type { SavedAddress } from "@/lib/addresses";
import { deliveryAddressSchema } from "@/lib/checkout-validation";

type AddressForm = {
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  area: string;
  city: string;
  postalCode: string;
};

const EMPTY_FORM: AddressForm = {
  recipientName: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  area: "",
  city: "Dhaka",
  postalCode: "",
};

const fields: Array<{
  key: keyof AddressForm;
  label: string;
  type?: "text" | "tel";
  required?: boolean;
  autoComplete: string;
  wide?: boolean;
  maxLength: number;
}> = [
  {
    key: "recipientName",
    label: "Recipient name",
    required: true,
    autoComplete: "name",
    maxLength: 100,
  },
  {
    key: "phone",
    label: "Bangladesh mobile number",
    type: "tel",
    required: true,
    autoComplete: "tel",
    maxLength: 14,
  },
  {
    key: "addressLine1",
    label: "Address line 1",
    required: true,
    autoComplete: "street-address",
    wide: true,
    maxLength: 180,
  },
  {
    key: "addressLine2",
    label: "Apartment / floor (optional)",
    autoComplete: "address-line2",
    wide: true,
    maxLength: 180,
  },
  {
    key: "area",
    label: "Area / thana",
    required: true,
    autoComplete: "address-level3",
    maxLength: 100,
  },
  {
    key: "city",
    label: "City / district",
    required: true,
    autoComplete: "address-level2",
    maxLength: 80,
  },
  {
    key: "postalCode",
    label: "Postal code (optional)",
    autoComplete: "postal-code",
    maxLength: 20,
  },
];

export default function AddressManager({ addresses }: { addresses: SavedAddress[] }) {
  const router = useRouter();
  const [form, setForm] = useState<AddressForm>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyAddressId, setBusyAddressId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const parsed = deliveryAddressSchema.safeParse({
      ...form,
      addressLine2: form.addressLine2 || undefined,
      postalCode: form.postalCode || undefined,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the address details.");
      return;
    }

    startTransition(async () => {
      const result = await createSavedAddress(parsed.data);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setForm(EMPTY_FORM);
      setNotice("Address saved to your account.");
      router.refresh();
    });
  }

  function removeAddress(addressId: string) {
    setError("");
    setNotice("");
    setBusyAddressId(addressId);

    startTransition(async () => {
      const result = await deleteSavedAddress(addressId);
      setBusyAddressId(null);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setNotice("Saved address removed.");
      router.refresh();
    });
  }

  return (
    <section
      className="mt-8 rounded-3xl border border-[var(--border)] bg-[var(--white)] p-6 shadow-lg shadow-black/5 sm:p-8"
      aria-labelledby="saved-addresses-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">DELIVERY PREFERENCES</p>
          <h2 id="saved-addresses-heading" className="mt-2 text-xl font-semibold">
            Saved addresses
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Save up to five addresses and select one during checkout.
          </p>
        </div>
        <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--muted)]">
          {addresses.length}/5 saved
        </span>
      </div>

      {addresses.length > 0 ? (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {addresses.map((address) => (
            <li
              key={address.id}
              className="rounded-2xl border border-[var(--border)] bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="break-words font-semibold">{address.recipientName}</h3>
                  <p className="mt-1 text-sm text-[var(--muted)]">{address.phone}</p>
                </div>
                <button
                  type="button"
                  className="shrink-0 text-xs font-semibold text-red-700 underline underline-offset-4 disabled:opacity-50"
                  disabled={isPending || busyAddressId === address.id}
                  onClick={() => removeAddress(address.id)}
                >
                  {busyAddressId === address.id ? "Removing…" : "Remove"}
                </button>
              </div>
              <p className="mt-3 break-words text-sm leading-6">
                {address.addressLine1}
                {address.addressLine2 ? `, ${address.addressLine2}` : ""}
                <br />
                {address.area}, {address.city}
                {address.postalCode ? ` ${address.postalCode}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 rounded-2xl border border-dashed border-[var(--border)] p-5">
          <p className="font-medium">No saved addresses yet</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Add a delivery address below. You can still enter a one-time address at
            checkout.
          </p>
        </div>
      )}

      {addresses.length < 5 && (
        <form onSubmit={submit} className="mt-7 border-t border-[var(--border)] pt-6">
          <h3 className="font-semibold">Add a delivery address</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {fields.map((field) => (
              <label
                key={field.key}
                className={`grid gap-2 text-sm font-medium ${field.wide ? "sm:col-span-2" : ""}`}
              >
                {field.label}
                <input
                  type={field.type ?? "text"}
                  value={form[field.key]}
                  required={field.required}
                  maxLength={field.maxLength}
                  autoComplete={field.autoComplete}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      [field.key]: event.target.value,
                    }))
                  }
                  className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-white px-3 text-sm outline-none transition focus-visible:border-[var(--blue)] focus-visible:ring-2 focus-visible:ring-[var(--blue)]/20"
                />
              </label>
            ))}
          </div>

          {error && (
            <p className="mt-4 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-4 text-sm text-emerald-700" role="status">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="button button-primary mt-5 disabled:cursor-wait disabled:opacity-60"
          >
            {isPending ? "Saving…" : "Save address"}
          </button>
        </form>
      )}

      {addresses.length >= 5 && (
        <p className="mt-6 text-sm text-[var(--muted)]">
          You have reached the five-address limit. Remove an address before adding
          another.
        </p>
      )}

      {error && addresses.length >= 5 && (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      {notice && addresses.length >= 5 && (
        <p className="mt-3 text-sm text-emerald-700" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
