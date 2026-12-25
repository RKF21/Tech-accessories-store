import "server-only";

import { getCurrentSession } from "@/lib/auth-session";
import { expirePendingOrders } from "@/lib/expire-pending-orders";
import { getEnabledPaymentMethods } from "@/lib/payment-config";
import { prisma } from "@/lib/prisma";
import { getSslcommerzConfig } from "@/lib/sslcommerz";

export type CheckoutData = NonNullable<Awaited<ReturnType<typeof getCheckoutData>>>;

/** Everything the checkout page needs; prices are display-only. */
export async function getCheckoutData() {
  const session = await getCurrentSession();
  if (!session?.user?.id) return null;
  const userId = session.user.id;

  await expirePendingOrders(25);

  const [cart, deliveryOptions, addresses] = await Promise.all([
    prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                slug: true,
                priceTk: true,
                stockQuantity: true,
                status: true,
              },
            },
          },
        },
      },
    }),
    prisma.deliveryOption.findMany({
      where: { isActive: true },
      orderBy: { feeTk: "asc" },
      select: { id: true, name: true, description: true, feeTk: true },
    }),
    prisma.address.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: {
        id: true,
        recipientName: true,
        phone: true,
        addressLine1: true,
        addressLine2: true,
        area: true,
        city: true,
        postalCode: true,
      },
    }),
  ]);

  const items = (cart?.items ?? [])
    .filter((item) => item.product.status === "ACTIVE" && item.product.stockQuantity > 0)
    .map((item) => ({
      productId: item.product.id,
      name: item.product.name,
      sku: item.product.sku,
      slug: item.product.slug,
      priceTk: item.product.priceTk,
      stockQuantity: item.product.stockQuantity,
      quantity: item.quantity,
    }));

  return {
    items,
    deliveryOptions,
    addresses,
    paymentMethods: getEnabledPaymentMethods(),
    gatewayTestMode: getSslcommerzConfig()?.live === false,
  };
}
