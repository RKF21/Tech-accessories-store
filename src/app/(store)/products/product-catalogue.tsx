import Link from "next/link";
import { connection } from "next/server";

import RevealGroup from "@/components/motion/reveal-group";
import ProductCard from "@/components/store/product-card";
import {
  getActiveCategories,
  getActiveProducts,
  type ProductSortOption,
} from "@/lib/products";

type SearchParams = Promise<{
  q?: string | string[];
  category?: string | string[];
  sort?: string | string[];
}>;

type ProductCatalogueProps = {
  searchParams: SearchParams;
};

function getSingleValue(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

const sortOptions: { value: ProductSortOption; label: string }[] = [
  { value: "featured", label: "Featured first" },
  { value: "newest", label: "Newest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

export default async function ProductCatalogue({ searchParams }: ProductCatalogueProps) {
  await connection();

  const params = await searchParams;
  const query = getSingleValue(params.q).trim().slice(0, 100);
  const requestedCategory = getSingleValue(params.category).trim();
  const requestedSort = getSingleValue(params.sort);

  const categories = await getActiveCategories();

  // Only use category slugs that exist among categories with active products.
  const selectedCategory = categories.some(
    (category) => category.slug === requestedCategory,
  )
    ? requestedCategory
    : "";

  // Unknown sort values safely fall back to the default.
  const sort: ProductSortOption = sortOptions.some(
    (option) => option.value === requestedSort,
  )
    ? (requestedSort as ProductSortOption)
    : "featured";

  const products = await getActiveProducts({
    query,
    category: selectedCategory,
    sort,
  });

  const hasFilters = Boolean(query || selectedCategory || sort !== "featured");

  return (
    <>
      <section
        className="mb-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-6"
        aria-labelledby="catalogue-filter-heading"
      >
        <div className="mb-5">
          <p className="eyebrow">FIND YOUR NEXT ESSENTIAL</p>
          <h2 id="catalogue-filter-heading" className="mt-2 text-xl font-semibold">
            Explore the collection
          </h2>
        </div>

        <form action="/products" method="get" className="grid gap-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
            <div className="grid gap-2">
              <label htmlFor="product-search" className="text-sm font-medium">
                Search products
              </label>
              <input
                id="product-search"
                name="q"
                type="search"
                maxLength={100}
                defaultValue={query}
                placeholder="Try charger or USB-C hub"
                className="min-h-12 w-full rounded-xl border border-white/15 bg-black/20 px-4 text-base text-current placeholder:text-gray-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
              />
            </div>

            <div className="grid gap-2">
              <label htmlFor="product-category" className="text-sm font-medium">
                Category
              </label>
              <select
                id="product-category"
                name="category"
                defaultValue={selectedCategory}
                className="min-h-12 w-full rounded-xl border border-white/15 bg-black/20 px-3 text-base text-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-2">
              <label htmlFor="product-sort" className="text-sm font-medium">
                Sort by
              </label>
              <select
                id="product-sort"
                name="sort"
                defaultValue={sort}
                className="min-h-12 w-full rounded-xl border border-white/15 bg-black/20 px-3 text-base text-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="min-h-12 rounded-xl bg-cyan-300 px-6 font-semibold text-slate-950 transition-colors hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              Apply filters
            </button>
          </div>

          {hasFilters && (
            <p className="text-sm text-gray-400">
              Filters are active.{" "}
              <Link
                href="/products"
                className="font-medium text-cyan-300 underline underline-offset-4 hover:text-cyan-200"
              >
                Clear all filters
              </Link>
            </p>
          )}
        </form>
      </section>

      <div className="catalogue-toolbar">
        <p aria-live="polite" aria-atomic="true">
          <strong>{products.length}</strong>{" "}
          {products.length === 1 ? "product" : "products"} found
        </p>
        <span className="demo-tag">LIVE CATALOGUE</span>
      </div>

      {products.length > 0 ? (
        <RevealGroup className="product-grid catalogue-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </RevealGroup>
      ) : (
        <section className="catalogue-empty" aria-live="polite">
          <h2>No matching products found.</h2>
          <p>
            Try a different search, choose another category, or clear your filters to
            explore the full collection.
          </p>
          <Link className="back-link mt-5 inline-flex" href="/products">
            Clear filters
          </Link>
        </section>
      )}
    </>
  );
}
