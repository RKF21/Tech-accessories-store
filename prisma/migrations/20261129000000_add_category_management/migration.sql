-- Categories can be archived by administrators without deleting their products.
ALTER TABLE "Category"
  ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
