import "server-only";

import type {
  FulfillmentStatus,
  OrderStatus,
  ProductStatus,
} from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { assertAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const PAGE_SIZE = 20;
export const LOW_STOCK_THRESHOLD = 5;

export function parsePage(value: string | string[] | undefined): number {
  const page = Number(Array.isArray(value) ? value[0] : value);
  return Number.isSafeInteger(page) && page >= 1 && page <= 10_000 ? page : 1;
}

/** Skip/take for a 1-based page. */
const paging = (page: number) => ({ skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });

const clean = (value: string | undefined) => (value ?? "").trim().slice(0, 100);

export type StockFilter = "all" | "low" | "out";

function stockWhere(filter: StockFilter): Prisma.ProductWhereInput {
  if (filter === "out") return { stockQuantity: 0 };
  if (filter === "low") return { stockQuantity: { gt: 0, lte: LOW_STOCK_THRESHOLD } };
  return {};
}

export async function getDashboard() {
  await assertAdmin();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    awaitingProcessing,
    processing,
    shipped,
    awaitingPayment,
    lowStock,
    outOfStock,
    recentValue,
    recentOrders,
    emailsFailed,
  ] = await Promise.all([
    prisma.order.count({
      where: { status: "CONFIRMED", fulfillmentStatus: "UNFULFILLED" },
    }),
    prisma.order.count({
      where: { status: "CONFIRMED", fulfillmentStatus: "PROCESSING" },
    }),
    prisma.order.count({ where: { status: "CONFIRMED", fulfillmentStatus: "SHIPPED" } }),
    prisma.order.count({ where: { status: "PENDING_PAYMENT" } }),
    prisma.product.count({
      where: { status: "ACTIVE", ...stockWhere("low") },
    }),
    prisma.product.count({ where: { status: "ACTIVE", stockQuantity: 0 } }),
    prisma.order.aggregate({
      where: { status: "CONFIRMED", createdAt: { gte: since } },
      _sum: { totalTk: true },
      _count: true,
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        fulfillmentStatus: true,
        totalTk: true,
        createdAt: true,
        recipientName: true,
        payments: { orderBy: { createdAt: "desc" }, take: 1, select: { method: true } },
      },
    }),
    prisma.emailOutbox.count({ where: { status: "FAILED" } }),
  ]);

  return {
    emailsFailed,
    awaitingProcessing,
    processing,
    shipped,
    awaitingPayment,
    lowStock,
    outOfStock,
    last30Days: { orders: recentValue._count, valueTk: recentValue._sum.totalTk ?? 0 },
    recentOrders,
  };
}

export async function listCategories(includeInactiveId?: string) {
  await assertAdmin();
  const where: Prisma.CategoryWhereInput = includeInactiveId
    ? { OR: [{ isActive: true }, { id: includeInactiveId }] }
    : { isActive: true };

  return prisma.category.findMany({
    where,
    orderBy: { name: "asc" },
    select: { id: true, name: true, isActive: true },
  });
}

export async function listAdminCategories() {
  await assertAdmin();
  return prisma.category.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isActive: true,
      _count: { select: { products: true } },
    },
  });
}

export async function getCategoryForEdit(categoryId: string) {
  await assertAdmin();
  return prisma.category.findUnique({
    where: { id: categoryId },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isActive: true,
      _count: { select: { products: true } },
    },
  });
}

export async function listProducts(params: {
  q?: string;
  status?: ProductStatus;
  page: number;
}) {
  await assertAdmin();
  const q = clean(params.q);
  const where: Prisma.ProductWhereInput = {
    ...(params.status ? { status: params.status } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { sku: { contains: q, mode: "insensitive" } },
            { slug: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      ...paging(params.page),
      select: {
        id: true,
        name: true,
        sku: true,
        slug: true,
        priceTk: true,
        stockQuantity: true,
        status: true,
        isFeatured: true,
        category: { select: { name: true } },
      },
    }),
  ]);
  return { total, products };
}

export async function getProductForEdit(productId: string) {
  await assertAdmin();
  const [product, images, history] = await Promise.all([
    prisma.product.findUnique({ where: { id: productId } }),
    prisma.productImage.findMany({
      where: { productId },
      orderBy: { position: "asc" },
      select: { id: true, path: true, alt: true },
    }),
    prisma.auditLog.findMany({
      where: { entityType: "product", entityId: productId },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        action: true,
        actorEmail: true,
        details: true,
        createdAt: true,
      },
    }),
  ]);
  return product ? { product, images, history } : null;
}

export async function listInventory(params: {
  filter: StockFilter;
  q?: string;
  page: number;
}) {
  await assertAdmin();
  const q = clean(params.q);
  const where: Prisma.ProductWhereInput = {
    status: { not: "ARCHIVED" },
    ...stockWhere(params.filter),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { sku: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: [{ stockQuantity: "asc" }, { name: "asc" }],
      ...paging(params.page),
      select: { id: true, name: true, sku: true, status: true, stockQuantity: true },
    }),
  ]);
  return { total, products };
}

export async function listOrders(params: {
  q?: string;
  status?: OrderStatus;
  fulfillment?: FulfillmentStatus;
  page: number;
}) {
  await assertAdmin();
  const q = clean(params.q);
  const where: Prisma.OrderWhereInput = {
    ...(params.status ? { status: params.status } : {}),
    ...(params.fulfillment ? { fulfillmentStatus: params.fulfillment } : {}),
    ...(q
      ? {
          OR: [
            { orderNumber: { contains: q, mode: "insensitive" } },
            { recipientName: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
            { user: { email: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...paging(params.page),
      select: {
        id: true,
        orderNumber: true,
        status: true,
        fulfillmentStatus: true,
        totalTk: true,
        createdAt: true,
        recipientName: true,
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { method: true, status: true },
        },
      },
    }),
  ]);
  return { total, orders };
}

export async function getAdminOrder(orderId: string) {
  await assertAdmin();
  const [order, history] = await Promise.all([
    prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        fulfillmentStatus: true,
        subtotalTk: true,
        deliveryFeeTk: true,
        totalTk: true,
        deliveryNameSnapshot: true,
        recipientName: true,
        phone: true,
        addressLine1: true,
        addressLine2: true,
        area: true,
        city: true,
        postalCode: true,
        createdAt: true,
        user: { select: { email: true, name: true } },
        shipment: { select: { provider: true, status: true, trackingCode: true } },
        items: {
          select: {
            id: true,
            productNameSnapshot: true,
            skuSnapshot: true,
            quantity: true,
            unitPriceTk: true,
            lineTotalTk: true,
          },
        },
        payments: {
          orderBy: { createdAt: "desc" },
          select: { id: true, method: true, status: true, createdAt: true },
        },
      },
    }),
    prisma.auditLog.findMany({
      where: { entityType: "order", entityId: orderId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        action: true,
        actorEmail: true,
        details: true,
        createdAt: true,
      },
    }),
  ]);
  return order ? { order, history } : null;
}

export async function listAuditLogs(params: { page: number }) {
  await assertAdmin();
  const [total, entries] = await Promise.all([
    prisma.auditLog.count(),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      ...paging(params.page),
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        actorEmail: true,
        details: true,
        createdAt: true,
      },
    }),
  ]);
  return { total, entries };
}

export async function listEmails(params: { page: number }) {
  await assertAdmin();
  const [total, emails] = await Promise.all([
    prisma.emailOutbox.count(),
    prisma.emailOutbox.findMany({
      orderBy: { createdAt: "desc" },
      ...paging(params.page),
      select: {
        id: true,
        kind: true,
        toEmail: true,
        status: true,
        attempts: true,
        lastError: true,
        createdAt: true,
        sentAt: true,
        order: { select: { id: true, orderNumber: true } },
      },
    }),
  ]);
  return { total, emails };
}

/** What deleting a product would remove or affect; shown in the confirmation dialog. */
export async function getProductDeleteImpact(productId: string) {
  await assertAdmin();
  const [orderLines, carts, images, product] = await Promise.all([
    prisma.orderItem.findMany({ where: { productId }, select: { orderId: true } }),
    prisma.cartItem.count({ where: { productId } }),
    prisma.productImage.count({ where: { productId } }),
    prisma.product.findUnique({
      where: { id: productId },
      select: { stockQuantity: true },
    }),
  ]);
  return {
    orders: new Set(orderLines.map((line) => line.orderId)).size,
    carts,
    images,
    stock: product?.stockQuantity ?? 0,
  };
}
