CREATE TYPE "OrderStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED');
CREATE TYPE "PaymentMethod" AS ENUM ('SIMULATED_ONLINE', 'COD');
CREATE TABLE "address" (
  "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "recipientName" TEXT NOT NULL, "phone" TEXT NOT NULL,
  "addressLine1" TEXT NOT NULL, "addressLine2" TEXT, "area" TEXT NOT NULL, "city" TEXT NOT NULL,
  "postalCode" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "address_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "delivery_option" (
  "id" TEXT NOT NULL, "code" TEXT NOT NULL, "name" TEXT NOT NULL, "description" TEXT NOT NULL,
  "feeTk" INTEGER NOT NULL, "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "delivery_option_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "store_order" (
  "id" TEXT NOT NULL, "orderNumber" TEXT NOT NULL, "userId" TEXT NOT NULL, "deliveryOptionId" TEXT NOT NULL,
  "recipientName" TEXT NOT NULL, "phone" TEXT NOT NULL, "addressLine1" TEXT NOT NULL, "addressLine2" TEXT,
  "area" TEXT NOT NULL, "city" TEXT NOT NULL, "postalCode" TEXT, "deliveryNameSnapshot" TEXT NOT NULL,
  "deliveryFeeTk" INTEGER NOT NULL, "subtotalTk" INTEGER NOT NULL, "totalTk" INTEGER NOT NULL,
  "status" "OrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT', "checkoutKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "store_order_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "order_item" (
  "id" TEXT NOT NULL, "orderId" TEXT NOT NULL, "productId" TEXT NOT NULL,
  "productNameSnapshot" TEXT NOT NULL, "skuSnapshot" TEXT NOT NULL, "unitPriceTk" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL, "lineTotalTk" INTEGER NOT NULL,
  CONSTRAINT "order_item_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "payment_attempt" (
  "id" TEXT NOT NULL, "orderId" TEXT NOT NULL, "method" "PaymentMethod" NOT NULL DEFAULT 'SIMULATED_ONLINE',
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING', "reference" TEXT NOT NULL, "idempotencyKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payment_attempt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "delivery_option_code_key" ON "delivery_option"("code");
CREATE UNIQUE INDEX "store_order_orderNumber_key" ON "store_order"("orderNumber");
CREATE UNIQUE INDEX "store_order_userId_checkoutKey_key" ON "store_order"("userId", "checkoutKey");
CREATE INDEX "store_order_userId_createdAt_idx" ON "store_order"("userId", "createdAt");
CREATE INDEX "store_order_status_createdAt_idx" ON "store_order"("status", "createdAt");
CREATE INDEX "address_userId_updatedAt_idx" ON "address"("userId", "updatedAt");
CREATE INDEX "order_item_orderId_idx" ON "order_item"("orderId");
CREATE UNIQUE INDEX "payment_attempt_reference_key" ON "payment_attempt"("reference");
CREATE UNIQUE INDEX "payment_attempt_idempotencyKey_key" ON "payment_attempt"("idempotencyKey");
CREATE INDEX "payment_attempt_orderId_createdAt_idx" ON "payment_attempt"("orderId", "createdAt");
ALTER TABLE "address" ADD CONSTRAINT "address_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_order" ADD CONSTRAINT "store_order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "store_order" ADD CONSTRAINT "store_order_deliveryOptionId_fkey" FOREIGN KEY ("deliveryOptionId") REFERENCES "delivery_option"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "store_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "store_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
