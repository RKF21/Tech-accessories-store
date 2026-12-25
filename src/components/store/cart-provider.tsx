"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  addCartItem,
  getCartSnapshot,
  getCustomerCartSnapshot,
  mergeGuestCart,
  syncCustomerCart,
  type CartProduct,
  type CartRequestItem,
} from "@/app/cart-actions";

const STORAGE_KEY = "nexora-guest-cart-v1";
const MERGE_KEY_STORAGE = "nexora-guest-cart-merge-key-v1";
export const CART_REFRESH_EVENT = "nexora:cart-refresh";
export const CART_SIGNED_OUT_EVENT = "nexora:cart-signed-out";

type CartLine = CartProduct & { quantity: number };

type CartContextValue = {
  items: CartLine[];
  itemCount: number;
  subtotalTk: number;
  ready: boolean;
  busyProductId: string | null;
  message: string;
  addItem: (productId: string) => Promise<{ ok: boolean; message: string }>;
  setQuantity: (productId: string, quantity: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  refresh: () => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

export function getGuestCartItems(): CartRequestItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (item): item is CartRequestItem =>
          Boolean(item) &&
          typeof item.productId === "string" &&
          Number.isSafeInteger(item.quantity) &&
          item.quantity > 0,
      )
      .slice(0, 50);
  } catch {
    return [];
  }
}

export function getGuestCartMergeKey(): string {
  try {
    let key = window.localStorage.getItem(MERGE_KEY_STORAGE);
    if (!key) {
      key = window.crypto.randomUUID();
      window.localStorage.setItem(MERGE_KEY_STORAGE, key);
    }
    return key;
  } catch {
    // Without persistent storage, avoid pretending a retry can be idempotent.
    throw new Error(
      "Browser storage is unavailable. Enable local storage to sync your cart safely.",
    );
  }
}

export function clearGuestCart() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(MERGE_KEY_STORAGE);
  } catch {
    // Storage may be unavailable.
  }
}

export function notifyCartSessionChanged() {
  window.dispatchEvent(new Event(CART_REFRESH_EVENT));
}

/**
 * A successful sign-out must never trigger a read using a possibly stale
 * server session. The signed-out handler clears account UI immediately and
 * restores only the guest cart stored in this browser.
 */
export function notifyCartSignedOut() {
  window.dispatchEvent(new Event(CART_SIGNED_OUT_EVENT));
}

function saveGuestItems(items: CartLine[]) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        items.map(({ id, quantity }) => ({
          productId: id,
          quantity,
        })),
      ),
    );
  } catch {
    // The cart remains usable in memory if browser storage is unavailable.
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [isCustomerCart, setIsCustomerCart] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  // Prevent overlapping merge attempts in this browser tab.
  const mergeInProgress = useRef(false);
  const loadRequestId = useRef(0);

  const applyGuestSnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof getCartSnapshot>>) => {
      setIsCustomerCart(false);
      setItems(snapshot.items);
      saveGuestItems(snapshot.items);
      setMessage(snapshot.messages.join(" "));
    },
    [],
  );

  const applyCustomerSnapshot = useCallback(
    (snapshot: NonNullable<Awaited<ReturnType<typeof getCustomerCartSnapshot>>>) => {
      setIsCustomerCart(true);
      setItems(snapshot.items);

      // Never write customer data over the guest cart in localStorage.
      setMessage(snapshot.messages.join(" "));
    },
    [],
  );

  // Shared loading flow for initial load, refresh and login events.

  const loadCart = useCallback(async () => {
    const requestId = ++loadRequestId.current;

    const isLatestRequest = () => requestId === loadRequestId.current;

    try {
      const customerSnapshot = await getCustomerCartSnapshot();

      if (!isLatestRequest()) return;

      if (customerSnapshot) {
        const guestItems = getGuestCartItems();
        let mergeFailed = false;

        if (guestItems.length > 0 && !mergeInProgress.current) {
          mergeInProgress.current = true;

          try {
            await mergeGuestCart(guestItems, getGuestCartMergeKey());

            if (!isLatestRequest()) return;

            clearGuestCart();
          } catch {
            mergeFailed = true;
          } finally {
            mergeInProgress.current = false;
          }
        }

        if (!isLatestRequest()) return;

        const latestCustomerCart = await getCustomerCartSnapshot();

        if (!isLatestRequest()) return;

        if (latestCustomerCart) {
          applyCustomerSnapshot(latestCustomerCart);

          if (mergeFailed) {
            setMessage(
              "Your account is signed in, but your guest cart couldn't be merged. Please refresh the cart to retry.",
            );
          }

          return;
        }
      }

      if (!isLatestRequest()) return;

      const guestSnapshot = await getCartSnapshot(getGuestCartItems());

      if (!isLatestRequest()) return;

      applyGuestSnapshot(guestSnapshot);
    } catch {
      if (!isLatestRequest()) return;

      setMessage("We couldn't refresh your cart. Check your connection and try again.");
    }
  }, [applyCustomerSnapshot, applyGuestSnapshot]);

  const refresh = useCallback(async () => {
    await loadCart();
  }, [loadCart]);

  useEffect(() => {
    let active = true;

    const initialLoad = async () => {
      await loadCart();

      if (active) {
        setReady(true);
      }
    };

    const handleCartChange = () => {
      // Immediately remove the previous account's cart from the UI.
      setItems([]);
      setIsCustomerCart(false);
      setMessage("");

      void refresh();
    };

    const handleSignedOut = () => {
      // Invalidate any account-cart request that started before sign-out.
      const requestId = ++loadRequestId.current;

      // The count becomes zero immediately. We then restore only locally
      // stored guest items; no account-scoped server read is performed here.
      setItems([]);
      setIsCustomerCart(false);
      setBusyProductId(null);
      setMessage("");

      void getCartSnapshot(getGuestCartItems())
        .then((snapshot) => {
          if (!active || requestId !== loadRequestId.current) return;
          applyGuestSnapshot(snapshot);
          setReady(true);
        })
        .catch(() => {
          if (!active || requestId !== loadRequestId.current) return;
          setItems([]);
          setMessage("Signed out. Your guest cart could not be refreshed.");
          setReady(true);
        });
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        void refresh();
      }
    };

    void initialLoad();

    window.addEventListener(CART_REFRESH_EVENT, handleCartChange);
    window.addEventListener(CART_SIGNED_OUT_EVENT, handleSignedOut);
    window.addEventListener("storage", handleStorage);

    return () => {
      active = false;
      window.removeEventListener(CART_REFRESH_EVENT, handleCartChange);
      window.removeEventListener(CART_SIGNED_OUT_EVENT, handleSignedOut);
      window.removeEventListener("storage", handleStorage);
    };
  }, [loadCart, refresh, applyGuestSnapshot]);

  const addItem = useCallback(
    async (productId: string) => {
      setBusyProductId(productId);
      setMessage("");

      try {
        const requestedItems = items.map(({ id, quantity }) => ({
          productId: id,
          quantity,
        }));

        if (isCustomerCart) {
          const snapshot = await syncCustomerCart([
            ...requestedItems.filter((item) => item.productId !== productId),
            {
              productId,
              quantity:
                (requestedItems.find((item) => item.productId === productId)?.quantity ??
                  0) + 1,
            },
          ]);
          applyCustomerSnapshot(snapshot);
        } else {
          const result = await addCartItem(requestedItems, productId, 1);
          if (!result.ok) {
            setMessage(result.message);
            return { ok: false, message: result.message };
          }
          applyGuestSnapshot(result.data);
        }

        setMessage("Added to your cart.");

        return {
          ok: true,
          message: "Added to your cart.",
        };
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Couldn't add this item.";

        setMessage(errorMessage);

        return {
          ok: false,
          message: errorMessage,
        };
      } finally {
        setBusyProductId(null);
      }
    },
    [items, isCustomerCart, applyCustomerSnapshot, applyGuestSnapshot],
  );

  const setQuantity = useCallback(
    async (productId: string, quantity: number) => {
      if (!Number.isSafeInteger(quantity) || quantity < 1) return;

      setBusyProductId(productId);
      setMessage("");

      try {
        const requestedItems = items
          .filter((item) => item.id !== productId)
          .map(({ id, quantity: currentQuantity }) => ({
            productId: id,
            quantity: currentQuantity,
          }));

        requestedItems.push({ productId, quantity });

        if (isCustomerCart) {
          const snapshot = await syncCustomerCart(requestedItems);
          applyCustomerSnapshot(snapshot);
        } else {
          const snapshot = await getCartSnapshot(requestedItems);
          applyGuestSnapshot(snapshot);
        }
      } catch {
        setMessage("Couldn't update the quantity. Please try again.");
      } finally {
        setBusyProductId(null);
      }
    },
    [items, isCustomerCart, applyCustomerSnapshot, applyGuestSnapshot],
  );

  const removeItem = useCallback(
    async (productId: string) => {
      const requestedItems = items
        .filter((item) => item.id !== productId)
        .map(({ id, quantity }) => ({
          productId: id,
          quantity,
        }));

      setMessage("");

      try {
        if (isCustomerCart) {
          const snapshot = await syncCustomerCart(requestedItems);
          applyCustomerSnapshot(snapshot);
        } else {
          const snapshot = await getCartSnapshot(requestedItems);
          applyGuestSnapshot(snapshot);
        }

        setMessage("Item removed from your cart.");
      } catch {
        setMessage("Couldn't remove this item. Please try again.");
      }
    },
    [items, isCustomerCart, applyCustomerSnapshot, applyGuestSnapshot],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotalTk: items.reduce((sum, item) => sum + item.priceTk * item.quantity, 0),
      ready,
      busyProductId,
      message,
      addItem,
      setQuantity,
      removeItem,
      refresh,
    }),
    [items, ready, busyProductId, message, addItem, setQuantity, removeItem, refresh],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart must be used inside CartProvider.");
  }

  return context;
}
