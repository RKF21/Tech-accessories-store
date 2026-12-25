-- Defence in depth: the application already validates these rules, but the
-- database must refuse impossible values even if a code path is ever wrong.
-- Prisma does not model CHECK constraints, so they live only in this migration.

ALTER TABLE "Product"
  ADD CONSTRAINT "Product_stockQuantity_nonnegative" CHECK ("stockQuantity" >= 0),
  ADD CONSTRAINT "Product_priceTk_nonnegative" CHECK ("priceTk" >= 0),
  ADD CONSTRAINT "Product_compareAtPriceTk_valid"
    CHECK ("compareAtPriceTk" IS NULL OR "compareAtPriceTk" >= "priceTk");

ALTER TABLE "cart_item"
  ADD CONSTRAINT "cart_item_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "delivery_option"
  ADD CONSTRAINT "delivery_option_feeTk_nonnegative" CHECK ("feeTk" >= 0);

ALTER TABLE "store_order"
  ADD CONSTRAINT "store_order_amounts_valid"
    CHECK ("subtotalTk" >= 0 AND "deliveryFeeTk" >= 0
           AND "totalTk" = "subtotalTk" + "deliveryFeeTk");

ALTER TABLE "order_item"
  ADD CONSTRAINT "order_item_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "order_item_amounts_valid"
    CHECK ("unitPriceTk" >= 0 AND "lineTotalTk" = "unitPriceTk" * "quantity");
