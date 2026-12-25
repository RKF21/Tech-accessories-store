import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth-session";
import { getCheckoutData } from "@/lib/checkout-data";
import CheckoutForm from "@/components/checkout/checkout-form";
export const metadata = { title: "Checkout", robots: { index: false, follow: false } };
async function CheckoutContent() {
  const session = await getCurrentSession();
  if (!session) redirect("/sign-in?next=%2Fcheckout");
  const data = await getCheckoutData();
  if (!data) redirect("/sign-in?next=%2Fcheckout");
  return (
    <main id="main-content" className="section-shell py-10 sm:py-14">
      <nav className="breadcrumb">
        <Link href="/cart">Cart</Link>
        <span>/</span>
        <span aria-current="page">Checkout</span>
      </nav>
      <p className="eyebrow mt-6">SECURE CHECKOUT · DEVELOPMENT MODE</p>
      <h1 className="mt-2 mb-8 text-4xl font-semibold tracking-tight">
        Complete your order
      </h1>
      <CheckoutForm data={data} />
    </main>
  );
}
export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="section-shell py-16">
          Loading checkout…
        </main>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
