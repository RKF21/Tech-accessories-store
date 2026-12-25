-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'SSLCOMMERZ';

-- AlterTable
ALTER TABLE "payment_attempt" ADD COLUMN     "providerRef" TEXT;

-- CreateTable
CREATE TABLE "shipment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'BOOKING',
    "consignmentId" TEXT,
    "trackingCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_otp" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sends" INTEGER NOT NULL DEFAULT 1,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastSentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),

    CONSTRAINT "order_otp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shipment_orderId_key" ON "shipment"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "order_otp_orderId_key" ON "order_otp"("orderId");

-- AddForeignKey
ALTER TABLE "shipment" ADD CONSTRAINT "shipment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "store_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_otp" ADD CONSTRAINT "order_otp_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "store_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security, as for every other table (see enable_row_level_security).
ALTER TABLE "shipment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_otp" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE "shipment", "order_otp" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE "shipment", "order_otp" FROM authenticated';
  END IF;
END
$$;
