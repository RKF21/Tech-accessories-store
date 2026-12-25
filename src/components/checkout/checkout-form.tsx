"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createCheckoutOrder, getCheckoutOrderByKey } from "@/app/checkout-actions";
import { notifyCartSessionChanged } from "@/components/store/cart-provider";
import { checkoutSchema } from "@/lib/checkout-validation";
import type { CheckoutData } from "@/lib/checkout-data";
import { PAYMENT_METHOD_LABELS, type PaymentMethodCode } from "@/lib/payment-config";

type FormState = {
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  area: string;
  city: string;
  postalCode: string;
  savedAddressId: string;
  deliveryOptionId: string;
  paymentMethod: PaymentMethodCode;
};

const money = (amount: number) => `৳${new Intl.NumberFormat("en-BD").format(amount)}`;
const CHECKOUT_KEY_STORAGE = "nexora:checkout-attempt-key";

const fields: Array<{
  key: Exclude<keyof FormState, "savedAddressId" | "deliveryOptionId" | "paymentMethod">;
  label: string;
  type: "text" | "tel";
  required: boolean;
  autoComplete: string;
  wide?: boolean;
  maxLength: number;
}> = [
  {
    key: "recipientName",
    label: "Recipient name",
    type: "text",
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
    label: "Address",
    type: "text",
    required: true,
    autoComplete: "street-address",
    wide: true,
    maxLength: 180,
  },
  {
    key: "addressLine2",
    label: "Apartment / floor (optional)",
    type: "text",
    required: false,
    autoComplete: "address-line2",
    wide: true,
    maxLength: 180,
  },
  {
    key: "area",
    label: "Area / thana",
    type: "text",
    required: true,
    autoComplete: "address-level3",
    maxLength: 100,
  },
  {
    key: "city",
    label: "City / district",
    type: "text",
    required: true,
    autoComplete: "address-level2",
    maxLength: 80,
  },
  {
    key: "postalCode",
    label: "Postal code (optional)",
    type: "text",
    required: false,
    autoComplete: "postal-code",
    maxLength: 20,
  },
];

export default function CheckoutForm({ data }: { data: CheckoutData }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [restoringAttempt, setRestoringAttempt] = useState(true);
  const checkoutKeyRef = useRef<string | null>(null);
  const [form, setForm] = useState<FormState>({
    recipientName: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    area: "",
    city: "Dhaka",
    postalCode: "",
    savedAddressId: "",
    deliveryOptionId: data.deliveryOptions[0]?.id ?? "",
    paymentMethod: data.paymentMethods[0] ?? "COD",
  });

  useEffect(() => {
    let active = true;
    let storedKey: string | null = null;

    try {
      storedKey = sessionStorage.getItem(CHECKOUT_KEY_STORAGE);
    } catch {
      // Storage may be disabled; there is no persisted attempt to resume.
    }

    if (!storedKey) {
      queueMicrotask(() => {
        if (active) {
          setRestoringAttempt(false);
        }
      });

      return () => {
        active = false;
      };
    }

    checkoutKeyRef.current = storedKey;
    void getCheckoutOrderByKey(storedKey)
      .then((order) => {
        if (!active) return;
        if (order?.status === "PENDING_PAYMENT") {
          notifyCartSessionChanged();
          router.replace(`/checkout/payment/${order.id}`);
          return;
        }
        if (order?.status === "CONFIRMED") {
          notifyCartSessionChanged();
          router.replace(`/account/orders/${order.id}`);
          return;
        }
        if (order?.status === "CANCELLED") {
          checkoutKeyRef.current = null;
          try {
            sessionStorage.removeItem(CHECKOUT_KEY_STORAGE);
          } catch {
            // The in-memory key is cleared even when browser storage is blocked.
          }
        }
        setRestoringAttempt(false);
      })
      .catch(() => {
        if (active) setRestoringAttempt(false);
      });

    return () => {
      active = false;
    };
    // This runs once on mount to recover a checkout whose response was lost.
  }, [router]);

  const delivery = data.deliveryOptions.find(
    (option) => option.id === form.deliveryOptionId,
  );
  const subtotal = data.items.reduce(
    (sum, item) => sum + item.priceTk * item.quantity,
    0,
  );
  const total = subtotal + (delivery?.feeTk ?? 0);

  function resetCheckoutAttempt() {
    checkoutKeyRef.current = null;
    try {
      sessionStorage.removeItem(CHECKOUT_KEY_STORAGE);
    } catch {
      // The in-memory key remains the fallback when browser storage is blocked.
    }
  }

  function getCheckoutKey() {
    if (checkoutKeyRef.current) return checkoutKeyRef.current;

    try {
      const stored = sessionStorage.getItem(CHECKOUT_KEY_STORAGE);
      if (stored) {
        checkoutKeyRef.current = stored;
        return stored;
      }
    } catch {
      // Fall through to an in-memory key for restricted browser contexts.
    }

    const key = crypto.randomUUID();
    checkoutKeyRef.current = key;
    try {
      sessionStorage.setItem(CHECKOUT_KEY_STORAGE, key);
    } catch {
      // In-memory retry protection still applies until this component unmounts.
    }
    return key;
  }

  function change<K extends keyof FormState>(key: K, value: FormState[K]) {
    resetCheckoutAttempt();
    setError("");
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(key !== "deliveryOptionId" &&
      key !== "savedAddressId" &&
      key !== "paymentMethod"
        ? { savedAddressId: "" }
        : {}),
    }));
  }

  function chooseSavedAddress(addressId: string) {
    resetCheckoutAttempt();
    setError("");
    if (!addressId) {
      setForm((current) => ({ ...current, savedAddressId: "" }));
      return;
    }

    const address = data.addresses.find((item) => item.id === addressId);
    if (!address) return;

    setForm((current) => ({
      ...current,
      recipientName: address.recipientName,
      phone: address.phone,
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2 ?? "",
      area: address.area,
      city: address.city,
      postalCode: address.postalCode ?? "",
      savedAddressId: address.id,
    }));
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const parsed = checkoutSchema.safeParse({ ...form, checkoutKey: getCheckoutKey() });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your delivery details.");
      return;
    }

    start(async () => {
      let result: Awaited<ReturnType<typeof createCheckoutOrder>>;
      try {
        result = await createCheckoutOrder(parsed.data);
      } catch {
        // The same checkout key is kept, so retrying cannot create a second order.
        setError("We couldn't reach the server. Check your connection and retry.");
        return;
      }

      if (!result.ok) {
        setError(result.message);
        return;
      }

      resetCheckoutAttempt();
      // The server emptied the saved cart; make the header badge and cart page match.
      notifyCartSessionChanged();
      const { id, orderNumber, status } = result.data;
      router.push(
        status === "PENDING_PAYMENT"
          ? `/checkout/payment/${id}`
          : `/checkout/success?order=${encodeURIComponent(orderNumber)}`,
      );
    });
  }

  if (data.items.length === 0) {
    return (
      <section className="rounded-3xl border border-[var(--border)] bg-white p-8">
        <h2 className="text-xl font-semibold">Your cart is empty or unavailable</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Add available products before checking out.
        </p>
        <Link className="button button-primary mt-5" href="/products">
          Browse products
        </Link>
      </section>
    );
  }

  if (data.deliveryOptions.length === 0) {
    return (
      <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4">
        No delivery options are configured yet. Please contact the store administrator.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-7">
        <section className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
          <p className="eyebrow">DELIVERY DETAILS</p>
          <h2 className="mt-2 text-2xl font-semibold">Where should we send it?</h2>

          {data.addresses.length > 0 && (
            <div className="mt-6">
              <label htmlFor="savedAddress" className="block text-sm font-medium">
                Use a saved address
              </label>
              <select
                id="savedAddress"
                value={form.savedAddressId}
                onChange={(event) => chooseSavedAddress(event.target.value)}
                className="mt-2 min-h-12 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-base"
              >
                <option value="">Enter a new address</option>
                {data.addresses.map((address) => (
                  <option key={address.id} value={address.id}>
                    {address.recipientName} — {address.area}, {address.city}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-[var(--muted)]">
                Saved address details are reloaded and ownership-checked on the server.
              </p>
            </div>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {fields.map((field) => (
              <label
                key={field.key}
                htmlFor={field.key}
                className={`${field.wide ? "sm:col-span-2" : ""} block text-sm font-medium`}
              >
                {field.label}
                <input
                  id={field.key}
                  name={field.key}
                  type={field.type}
                  required={field.required}
                  maxLength={field.maxLength}
                  autoComplete={field.autoComplete}
                  value={form[field.key]}
                  onChange={(event) => change(field.key, event.target.value)}
                  className="mt-2 min-h-12 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-base"
                />
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
          <p className="eyebrow">DELIVERY METHOD</p>
          <h2 className="mt-2 text-2xl font-semibold">Choose delivery</h2>
          <div className="mt-5 grid gap-3">
            {data.deliveryOptions.map((option) => (
              <label
                key={option.id}
                className={`flex cursor-pointer items-start justify-between gap-4 rounded-xl border p-4 ${
                  form.deliveryOptionId === option.id
                    ? "border-[var(--blue)] bg-blue-50/50"
                    : "border-[var(--border)]"
                }`}
              >
                <span className="flex gap-3">
                  <input
                    type="radio"
                    name="deliveryOption"
                    value={option.id}
                    checked={form.deliveryOptionId === option.id}
                    onChange={() => change("deliveryOptionId", option.id)}
                    className="mt-1"
                  />
                  <span>
                    <strong>{option.name}</strong>
                    <span className="mt-1 block text-sm text-[var(--muted)]">
                      {option.description}
                    </span>
                  </span>
                </span>
                <strong className="whitespace-nowrap">{money(option.feeTk)}</strong>
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
          <p className="eyebrow">PAYMENT</p>
          <h2 className="mt-2 text-2xl font-semibold">Choose payment</h2>
          {data.paymentMethods.length === 0 ? (
            <p
              role="alert"
              className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"
            >
              No payment method is available right now. Please contact the store.
            </p>
          ) : (
            <div className="mt-5 grid gap-3">
              {data.paymentMethods.map((method) => (
                <label
                  key={method}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                    form.paymentMethod === method
                      ? "border-[var(--blue)] bg-blue-50/50"
                      : "border-[var(--border)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={method}
                    checked={form.paymentMethod === method}
                    onChange={() => change("paymentMethod", method)}
                    className="mt-1"
                  />
                  <span>
                    <strong>{PAYMENT_METHOD_LABELS[method].name}</strong>
                    <span className="mt-1 block text-sm text-[var(--muted)]">
                      {method === "SSLCOMMERZ" && data.gatewayTestMode
                        ? "Test mode: use the sandbox test cards. No real money is charged."
                        : PAYMENT_METHOD_LABELS[method].description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </section>
      </div>

      <aside className="h-fit rounded-3xl border border-[var(--border)] bg-white p-6 lg:sticky lg:top-6">
        <p className="eyebrow">ORDER SUMMARY</p>
        <h2 className="mt-2 text-2xl font-semibold">Review order</h2>
        <div className="mt-5 space-y-4">
          {data.items.map((item) => (
            <div key={item.productId} className="flex justify-between gap-4 text-sm">
              <span>
                {item.name} <span className="text-[var(--muted)]">× {item.quantity}</span>
              </span>
              <strong>{money(item.priceTk * item.quantity)}</strong>
            </div>
          ))}
        </div>
        <div className="mt-5 space-y-3 border-t border-[var(--border)] pt-4 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <strong>{money(subtotal)}</strong>
          </div>
          <div className="flex justify-between">
            <span>Delivery</span>
            <strong>{money(delivery?.feeTk ?? 0)}</strong>
          </div>
          <div className="flex justify-between border-t border-[var(--border)] pt-4 text-base">
            <strong>Total</strong>
            <strong>{money(total)}</strong>
          </div>
        </div>
        {form.paymentMethod === "SIMULATED_ONLINE" && (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            Test payment: no real money is collected.
          </p>
        )}
        {error && (
          <p role="alert" aria-live="assertive" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={
            busy ||
            restoringAttempt ||
            !form.deliveryOptionId ||
            data.paymentMethods.length === 0
          }
          className="button button-primary mt-5 w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          {restoringAttempt
            ? "Checking previous checkout…"
            : busy
              ? "Placing order…"
              : form.paymentMethod === "COD"
                ? "Place order"
                : "Continue to payment"}
        </button>
        <Link
          className="mt-4 block text-center text-sm text-[var(--muted)] underline"
          href="/cart"
        >
          Return to cart
        </Link>
      </aside>
    </form>
  );
}
