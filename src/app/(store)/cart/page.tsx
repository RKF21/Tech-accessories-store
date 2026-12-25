import Link from "next/link";

import CartPage from "@/components/store/cart-page";

export const metadata = {
  title: "Your cart",
  robots: { index: false, follow: false },
};

export default function CartRoute() {
  return (
    <main id="main-content" className="cart-page section-shell">
      <nav aria-label="Breadcrumb" className="breadcrumb">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Cart</span>
      </nav>
      <CartPage />
    </main>
  );
}
