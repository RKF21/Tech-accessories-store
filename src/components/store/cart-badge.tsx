"use client";

import Link from "next/link";
import { useCart } from "@/components/store/cart-provider";

export default function CartBadge() {
  const { itemCount, ready } = useCart();
  return (
    <Link
      className="header-cta cart-header-link"
      href="/cart"
      aria-label={ready ? `Cart, ${itemCount} items` : "Cart"}
    >
      Cart <span aria-hidden="true">↗</span>
      <span key={itemCount} className="cart-count cart-count--bump" aria-live="polite">
        {ready ? itemCount : "—"}
      </span>
    </Link>
  );
}
