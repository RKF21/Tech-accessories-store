"use client";

import { useEffect, useState } from "react";
import { useCart } from "@/components/store/cart-provider";

export default function AddToCartButton({
  productId,
  disabled = false,
  className = "",
}: {
  productId: string;
  disabled?: boolean;
  className?: string;
}) {
  const { addItem, busyProductId, ready } = useCart();
  const [feedback, setFeedback] = useState("");
  const [justAdded, setJustAdded] = useState(false);

  const busy = busyProductId === productId;

  async function handleAddToCart() {
    setFeedback("");

    const result = await addItem(productId);

    setFeedback(result.message);
    setJustAdded(result.ok);
  }

  // The message under the button disappears by itself after a moment.
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 2500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  // Brief "Added" confirmation on the button itself.
  useEffect(() => {
    if (!justAdded) return;
    const timer = window.setTimeout(() => setJustAdded(false), 1600);
    return () => window.clearTimeout(timer);
  }, [justAdded]);

  return (
    <div className="add-cart-control">
      <button
        type="button"
        className={`button button-primary add-cart-button ${justAdded ? "is-added" : ""} ${className}`}
        disabled={disabled || !ready || busy}
        onClick={() => void handleAddToCart()}
      >
        {busy ? "Adding…" : justAdded ? "Added" : "Add to cart"}
        <span aria-hidden="true">{justAdded ? "✓" : "＋"}</span>
      </button>

      {feedback && (
        <span className="add-cart-message" role="status" aria-live="polite">
          {feedback}
        </span>
      )}
    </div>
  );
}
