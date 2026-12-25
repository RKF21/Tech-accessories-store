-- Add an independent fulfilment lifecycle for future COD support.
CREATE TYPE "FulfillmentStatus" AS ENUM (
  'UNFULFILLED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNED',
  'CANCELLED'
);

ALTER TABLE "store_order"
  ADD COLUMN "fulfillmentStatus" "FulfillmentStatus" NOT NULL DEFAULT 'UNFULFILLED',
  ADD COLUMN "requestFingerprint" TEXT,
  ADD COLUMN "expiresAt" TIMESTAMP(3);

-- Preserve existing order rows when this migration is applied to a database
-- that already contains development orders.
UPDATE "store_order"
SET
  "requestFingerprint" = 'legacy',
  "expiresAt" = "createdAt" + INTERVAL '30 minutes'
WHERE "requestFingerprint" IS NULL OR "expiresAt" IS NULL;

UPDATE "store_order"
SET "fulfillmentStatus" = 'CANCELLED'
WHERE "status" = 'CANCELLED';

ALTER TABLE "store_order"
  ALTER COLUMN "requestFingerprint" SET NOT NULL,
  ALTER COLUMN "expiresAt" SET NOT NULL;

CREATE INDEX "store_order_status_expiresAt_idx"
  ON "store_order"("status", "expiresAt");

-- Database-level invariants. These intentionally fail the migration if
-- existing data violates the store's non-negative whole-taka rules.
ALTER TABLE "Product"
  ADD CONSTRAINT "product_priceTk_nonnegative_check" CHECK ("priceTk" >= 0),
  ADD CONSTRAINT "product_compareAtPriceTk_nonnegative_check" CHECK ("compareAtPriceTk" IS NULL OR "compareAtPriceTk" >= 0),
  ADD CONSTRAINT "product_stockQuantity_nonnegative_check" CHECK ("stockQuantity" >= 0);

ALTER TABLE "delivery_option"
  ADD CONSTRAINT "delivery_option_feeTk_nonnegative_check" CHECK ("feeTk" >= 0);

ALTER TABLE "store_order"
  ADD CONSTRAINT "store_order_deliveryFeeTk_nonnegative_check" CHECK ("deliveryFeeTk" >= 0),
  ADD CONSTRAINT "store_order_subtotalTk_nonnegative_check" CHECK ("subtotalTk" >= 0),
  ADD CONSTRAINT "store_order_totalTk_nonnegative_check" CHECK ("totalTk" >= 0),
  ADD CONSTRAINT "store_order_total_matches_components_check" CHECK ("totalTk"::BIGINT = "subtotalTk"::BIGINT + "deliveryFeeTk"::BIGINT);

ALTER TABLE "order_item"
  ADD CONSTRAINT "order_item_unitPriceTk_nonnegative_check" CHECK ("unitPriceTk" >= 0),
  ADD CONSTRAINT "order_item_quantity_range_check" CHECK ("quantity" BETWEEN 1 AND 20),
  ADD CONSTRAINT "order_item_lineTotal_matches_components_check" CHECK ("lineTotalTk"::BIGINT = "unitPriceTk"::BIGINT * "quantity"::BIGINT);
