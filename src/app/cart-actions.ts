"use server";

import "server-only";

import { prisma } from "@/lib/prisma";

import { getCurrentSession } from "@/lib/auth-session";
import { fail, succeed, type ActionResult } from "@/lib/action-result";
import { MAX_CART_LINES, MAX_QUANTITY_PER_PRODUCT } from "@/lib/store-limits";

export type CartRequestItem = {
  productId: string;
  quantity: number;
};

export type CartProduct = {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  priceTk: number;
  stockQuantity: number;
  categoryName: string;
};

export type CartSnapshot = {
  items: Array<CartProduct & { quantity: number }>;
  unavailableCount: number;
  messages: string[];
};

function normalizeRequest(items: CartRequestItem[]): CartRequestItem[] {
  if (!Array.isArray(items)) return [];

  const merged = new Map<string, number>();
  for (const item of items.slice(0, MAX_CART_LINES * 2)) {
    if (
      !item ||
      typeof item.productId !== "string" ||
      item.productId.length > 100 ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1
    ) {
      continue;
    }

    merged.set(
      item.productId,
      Math.min(
        MAX_QUANTITY_PER_PRODUCT,
        (merged.get(item.productId) ?? 0) + item.quantity,
      ),
    );
  }

  return [...merged.entries()]
    .slice(0, MAX_CART_LINES)
    .map(([productId, quantity]) => ({ productId, quantity }));
}

export async function getCartSnapshot(
  requestedItems: CartRequestItem[],
): Promise<CartSnapshot> {
  const items = normalizeRequest(requestedItems);
  if (items.length === 0) {
    return { items: [], unavailableCount: 0, messages: [] };
  }

  const products = await prisma.product.findMany({
    where: {
      id: { in: items.map((item) => item.productId) },
      status: "ACTIVE",
    },
    select: {
      id: true,
      slug: true,
      name: true,
      summary: true,
      priceTk: true,
      stockQuantity: true,
      category: { select: { name: true } },
    },
  });

  const byId = new Map(products.map((product) => [product.id, product]));
  const messages: string[] = [];
  let unavailableCount = 0;
  const validItems: CartSnapshot["items"] = [];

  for (const requested of items) {
    const product = byId.get(requested.productId);
    if (!product || product.stockQuantity < 1) {
      unavailableCount += 1;
      continue;
    }

    const quantity = Math.min(
      requested.quantity,
      product.stockQuantity,
      MAX_QUANTITY_PER_PRODUCT,
    );
    if (quantity !== requested.quantity) {
      messages.push(
        `${product.name}: quantity adjusted to available stock (${quantity}).`,
      );
    }

    validItems.push({
      id: product.id,
      slug: product.slug,
      name: product.name,
      summary: product.summary,
      priceTk: product.priceTk,
      stockQuantity: product.stockQuantity,
      categoryName: product.category.name,
      quantity,
    });
  }

  if (unavailableCount > 0) {
    messages.push(`${unavailableCount} unavailable item(s) were removed from your cart.`);
  }

  return { items: validItems, unavailableCount, messages };
}

export async function addCartItem(
  requestedItems: CartRequestItem[],
  productId: string,
  requestedQuantity = 1,
): Promise<ActionResult<CartSnapshot>> {
  if (
    typeof productId !== "string" ||
    productId.length > 100 ||
    !Number.isSafeInteger(requestedQuantity) ||
    requestedQuantity < 1 ||
    requestedQuantity > MAX_QUANTITY_PER_PRODUCT
  ) {
    return fail("Choose a valid product quantity.");
  }

  const current = await getCartSnapshot(requestedItems);
  const product = await prisma.product.findFirst({
    where: { id: productId, status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      stockQuantity: true,
    },
  });

  if (!product) return fail("This product is no longer available.");
  if (product.stockQuantity < 1) return fail("This product is out of stock.");

  const existing = current.items.find((item) => item.id === productId);
  const nextQuantity = (existing?.quantity ?? 0) + requestedQuantity;
  if (nextQuantity > product.stockQuantity || nextQuantity > MAX_QUANTITY_PER_PRODUCT) {
    return fail(
      `Only ${Math.min(product.stockQuantity, MAX_QUANTITY_PER_PRODUCT)} unit(s) can be in your cart for this product.`,
    );
  }

  const nextItems = current.items
    .filter((item) => item.id !== productId)
    .map(({ id, quantity }) => ({ productId: id, quantity }));
  nextItems.push({ productId, quantity: nextQuantity });

  return succeed(await getCartSnapshot(nextItems));
}

export async function mergeGuestCart(
  guestItems: CartRequestItem[],
  mergeKey: string,
): Promise<CartSnapshot> {
  const session = await getCurrentSession();

  if (!session?.user?.id) {
    throw new Error("Please sign in to merge your cart.");
  }

  if (typeof mergeKey !== "string" || !/^[0-9a-f-]{36}$/i.test(mergeKey)) {
    throw new Error("A valid cart merge key is required.");
  }

  const requestedItems = normalizeRequest(guestItems);

  try {
    return await prisma.$transaction(async (tx) => {
      const cart = await tx.cart.upsert({
        where: { userId: session.user.id },
        create: { userId: session.user.id },
        update: {},
        select: { id: true },
      });

      // The receipt and cart writes share one transaction. A retry with the
      // same key cannot apply the same guest quantities twice.
      await tx.cartMerge.create({ data: { cartId: cart.id, mergeKey } });

      const existingItems = await tx.cartItem.findMany({
        where: { cartId: cart.id },
        select: {
          productId: true,
          quantity: true,
        },
      });

      const existingQuantities = new Map(
        existingItems.map((item) => [item.productId, item.quantity]),
      );

      const products = await tx.product.findMany({
        where: {
          id: { in: requestedItems.map((item) => item.productId) },
          status: "ACTIVE",
        },
        select: {
          id: true,
          stockQuantity: true,
        },
      });

      const availableProducts = new Map(products.map((product) => [product.id, product]));

      for (const item of requestedItems) {
        const product = availableProducts.get(item.productId);

        if (!product || product.stockQuantity < 1) {
          continue;
        }

        const combinedQuantity =
          (existingQuantities.get(item.productId) ?? 0) + item.quantity;

        const quantity = Math.min(
          combinedQuantity,
          product.stockQuantity,
          MAX_QUANTITY_PER_PRODUCT,
        );

        await tx.cartItem.upsert({
          where: {
            cartId_productId: {
              cartId: cart.id,
              productId: item.productId,
            },
          },
          create: {
            cartId: cart.id,
            productId: item.productId,
            quantity,
          },
          update: { quantity },
        });
      }

      const savedItems = await tx.cartItem.findMany({
        where: { cartId: cart.id },
        include: {
          product: {
            select: {
              id: true,
              slug: true,
              name: true,
              summary: true,
              priceTk: true,
              stockQuantity: true,
              status: true,
              category: { select: { name: true } },
            },
          },
        },
      });

      const validItems: CartSnapshot["items"] = [];
      const messages: string[] = [];
      let unavailableCount = 0;

      for (const item of savedItems) {
        const product = item.product;

        if (product.status !== "ACTIVE" || product.stockQuantity < 1) {
          unavailableCount += 1;
          await tx.cartItem.delete({ where: { id: item.id } });
          continue;
        }

        const quantity = Math.min(
          item.quantity,
          product.stockQuantity,
          MAX_QUANTITY_PER_PRODUCT,
        );

        if (quantity !== item.quantity) {
          await tx.cartItem.update({
            where: { id: item.id },
            data: { quantity },
          });

          messages.push(
            `${product.name}: quantity adjusted to available stock (${quantity}).`,
          );
        }

        validItems.push({
          id: product.id,
          slug: product.slug,
          name: product.name,
          summary: product.summary,
          priceTk: product.priceTk,
          stockQuantity: product.stockQuantity,
          categoryName: product.category.name,
          quantity,
        });
      }

      if (unavailableCount > 0) {
        messages.push(
          `${unavailableCount} unavailable item(s) were removed from your cart.`,
        );
      }

      return {
        items: validItems,
        unavailableCount,
        messages,
      };
    });
  } catch (error) {
    // A concurrent duplicate request may win the unique constraint. Treat
    // that exact retry as already applied; rethrow all other failures.
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      const receipt = await prisma.cartMerge.findUnique({
        where: {
          cartId_mergeKey: {
            cartId:
              (
                await prisma.cart.findUnique({
                  where: { userId: session.user.id },
                  select: { id: true },
                })
              )?.id ?? "",
            mergeKey,
          },
        },
        select: { id: true },
      });
      if (receipt) {
        const snapshot = await getCustomerCartSnapshot();
        if (snapshot) return snapshot;
      }
    }
    throw error;
  }
}

export async function getCustomerCartSnapshot(): Promise<CartSnapshot | null> {
  const session = await getCurrentSession();

  // null means the visitor is not signed in.
  if (!session?.user?.id) return null;

  return prisma.$transaction(async (tx) => {
    const cart = await tx.cart.findUnique({
      where: { userId: session.user.id },
      select: { id: true },
    });

    if (!cart) {
      return { items: [], unavailableCount: 0, messages: [] };
    }

    const savedItems = await tx.cartItem.findMany({
      where: { cartId: cart.id },
      include: {
        product: {
          select: {
            id: true,
            slug: true,
            name: true,
            summary: true,
            priceTk: true,
            stockQuantity: true,
            status: true,
            category: { select: { name: true } },
          },
        },
      },
    });

    const items: CartSnapshot["items"] = [];
    const messages: string[] = [];
    let unavailableCount = 0;

    for (const item of savedItems) {
      const product = item.product;

      if (product.status !== "ACTIVE" || product.stockQuantity < 1) {
        unavailableCount++;
        await tx.cartItem.delete({ where: { id: item.id } });
        continue;
      }

      const quantity = Math.min(
        item.quantity,
        product.stockQuantity,
        MAX_QUANTITY_PER_PRODUCT,
      );

      if (quantity !== item.quantity) {
        await tx.cartItem.update({
          where: { id: item.id },
          data: { quantity },
        });

        messages.push(
          `${product.name}: quantity adjusted to available stock (${quantity}).`,
        );
      }

      items.push({
        id: product.id,
        slug: product.slug,
        name: product.name,
        summary: product.summary,
        priceTk: product.priceTk,
        stockQuantity: product.stockQuantity,
        categoryName: product.category.name,
        quantity,
      });
    }

    if (unavailableCount > 0) {
      messages.push(
        `${unavailableCount} unavailable item(s) were removed from your cart.`,
      );
    }

    return { items, unavailableCount, messages };
  });
}

export async function syncCustomerCart(
  requestedItems: CartRequestItem[],
): Promise<CartSnapshot> {
  const session = await getCurrentSession();

  if (!session?.user?.id) {
    throw new Error("Please sign in to update your saved cart.");
  }

  const normalizedItems = normalizeRequest(requestedItems);
  const requestedProductIds = normalizedItems.map((item) => item.productId);
  const messages: string[] = [];

  await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id },
      update: {},
      select: { id: true },
    });

    const products =
      requestedProductIds.length > 0
        ? await tx.product.findMany({
            where: {
              id: { in: requestedProductIds },
              status: "ACTIVE",
              stockQuantity: { gt: 0 },
            },
            select: {
              id: true,
              name: true,
              stockQuantity: true,
            },
          })
        : [];

    const availableProducts = new Map(products.map((product) => [product.id, product]));

    const validProductIds: string[] = [];

    for (const item of normalizedItems) {
      const product = availableProducts.get(item.productId);

      if (!product) {
        messages.push("An unavailable product was removed from your cart.");
        continue;
      }

      const quantity = Math.min(
        item.quantity,
        product.stockQuantity,
        MAX_QUANTITY_PER_PRODUCT,
      );

      if (quantity !== item.quantity) {
        messages.push(
          `${product.name}: quantity adjusted to available stock (${quantity}).`,
        );
      }

      validProductIds.push(product.id);

      await tx.cartItem.upsert({
        where: {
          cartId_productId: {
            cartId: cart.id,
            productId: product.id,
          },
        },
        create: {
          cartId: cart.id,
          productId: product.id,
          quantity,
        },
        update: { quantity },
      });
    }

    // Remove saved lines that are no longer in the requested cart.
    await tx.cartItem.deleteMany({
      where: {
        cartId: cart.id,
        ...(validProductIds.length > 0 ? { productId: { notIn: validProductIds } } : {}),
      },
    });
  });

  const snapshot = await getCustomerCartSnapshot();

  if (!snapshot) {
    throw new Error("Your session expired. Please sign in again.");
  }

  return {
    ...snapshot,
    messages: [...messages, ...snapshot.messages],
  };
}
