"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useCart } from "@/components/store/cart-provider";
import { formatMoney } from "@/lib/demo-products";

export default function CartPage() {
  const {
    items,
    itemCount,
    subtotalTk,
    ready,
    busyProductId,
    message,
    setQuantity,
    removeItem,
    refresh,
  } = useCart();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!ready) {
    return (
      <>
        {/* Same heading block as the loaded cart, so nothing jumps when it arrives. */}
        <section className="cart-heading" aria-live="polite" aria-busy="true">
          <p className="eyebrow">YOUR SELECTION / 001</p>
          <h1>Your cart</h1>
          <p>Checking current product prices and availability…</p>
        </section>
      </>
    );
  }

  return (
    <>
      <section className="cart-heading">
        <p className="eyebrow">YOUR SELECTION / 001</p>
        <h1>
          Your cart<span>.</span>
        </h1>
        <p>Review your essentials before moving to checkout.</p>
      </section>

      {message && (
        <div className="cart-notice" role="status" aria-live="polite">
          <span>{message}</span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="cart-refresh-button"
          >
            Refresh cart
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <section className="cart-state">
          <span className="cart-state-mark" aria-hidden="true">
            ＋
          </span>
          <p className="eyebrow">NOTHING HERE — YET</p>
          <h2>Your next essential is out there.</h2>
          <p>Your cart is empty. Explore the collection and add something useful.</p>
          <Link className="button button-primary" href="/products">
            Explore products <span aria-hidden="true">↗</span>
          </Link>
        </section>
      ) : (
        <div className="cart-layout">
          <section className="cart-items-panel" aria-label="Items in your cart">
            <div className="cart-items-header">
              <h2>Selected essentials</h2>
              <span>
                {itemCount} {itemCount === 1 ? "item" : "items"}
              </span>
            </div>

            <ul className="cart-item-list">
              {items.map((item) => (
                <li className="cart-item" key={item.id}>
                  <div className="cart-item-art" aria-hidden="true">
                    <span className="art-orbit" />
                    <span className="art-device" />
                    <span className="art-detail" />
                  </div>
                  <div className="cart-item-content">
                    <p className="eyebrow">{item.categoryName}</p>
                    <Link className="cart-item-title" href={`/products/${item.slug}`}>
                      {item.name}
                    </Link>
                    {item.summary && <p className="cart-item-summary">{item.summary}</p>}
                    <div className="cart-item-actions">
                      <div
                        className="quantity-control"
                        aria-label={`Quantity for ${item.name}`}
                      >
                        <button
                          type="button"
                          aria-label={`Decrease ${item.name} quantity`}
                          disabled={busyProductId === item.id || item.quantity <= 1}
                          onClick={() => void setQuantity(item.id, item.quantity - 1)}
                        >
                          −
                        </button>
                        <output aria-label="Quantity">{item.quantity}</output>
                        <button
                          type="button"
                          aria-label={`Increase ${item.name} quantity`}
                          disabled={
                            busyProductId === item.id ||
                            item.quantity >= Math.min(item.stockQuantity, 20)
                          }
                          onClick={() => void setQuantity(item.id, item.quantity + 1)}
                        >
                          ＋
                        </button>
                      </div>
                      <button
                        className="cart-remove-button"
                        type="button"
                        disabled={busyProductId === item.id}
                        onClick={() => removeItem(item.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <div className="cart-item-price">
                    <strong>{formatMoney(item.priceTk * item.quantity)}</strong>
                    <span>{formatMoney(item.priceTk)} / unit</span>
                  </div>
                </li>
              ))}
            </ul>
            <Link className="cart-continue-link" href="/products">
              <span aria-hidden="true">←</span> Continue shopping
            </Link>
          </section>

          <aside className="cart-summary" aria-labelledby="cart-summary-title">
            <p className="eyebrow">ORDER OVERVIEW</p>
            <h2 id="cart-summary-title">Summary</h2>
            <div className="cart-summary-row">
              <span>Items ({itemCount})</span>
              <strong>{formatMoney(subtotalTk)}</strong>
            </div>
            <div className="cart-summary-row">
              <span>Delivery</span>
              <span>Calculated at checkout</span>
            </div>
            <div className="cart-summary-total">
              <span>Subtotal</span>
              <strong>{formatMoney(subtotalTk)}</strong>
            </div>
            <p className="cart-summary-note">
              Prices are refreshed from the catalogue. Delivery fees and final order
              totals will be calculated later during checkout.
            </p>
            <Link className="button cart-checkout-button" href="/checkout">
              Continue to checkout <span aria-hidden="true">↗</span>
            </Link>
            <p className="cart-development-note">
              Final prices and delivery are confirmed at checkout.
            </p>
          </aside>
        </div>
      )}
    </>
  );
}
