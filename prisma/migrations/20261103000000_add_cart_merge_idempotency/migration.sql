CREATE TABLE "cart_merge" (
    "id" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "mergeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cart_merge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cart_merge_cartId_mergeKey_key" ON "cart_merge"("cartId", "mergeKey");
CREATE INDEX "cart_merge_createdAt_idx" ON "cart_merge"("createdAt");
ALTER TABLE "cart_merge" ADD CONSTRAINT "cart_merge_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;
