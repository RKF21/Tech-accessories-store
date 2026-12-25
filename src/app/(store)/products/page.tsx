import Link from "next/link";
import { Suspense } from "react";

import ProductCatalogue from "@/app/(store)/products/product-catalogue";
import { getSiteUrl } from "@/lib/site-url";

export const metadata = {
  title: "Products | NEXORA",
  description:
    "Explore NEXORA's collection of tech accessories for power, connectivity, and everyday productivity.",
  alternates: {
    canonical: new URL("/products", getSiteUrl()).toString(),
  },
};

type ProductsPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
    sort?: string | string[];
  }>;
};

export default function ProductsPage({ searchParams }: ProductsPageProps) {
  return (
    <main id="main-content" className="catalogue-page section-shell">
      <nav aria-label="Breadcrumb" className="breadcrumb">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Products</span>
      </nav>

      <section className="catalogue-heading">
        <p className="eyebrow">THE NEXORA COLLECTION</p>
        <h1>
          Everyday tech.
          <br />
          <span>Elevated.</span>
        </h1>
        <p>
          Explore our collection of power, connectivity, mobile essentials, and
          thoughtfully designed workspace accessories.
        </p>
      </section>

      <Suspense
        fallback={
          <section className="catalogue-empty" aria-live="polite" aria-busy="true">
            <p>Loading the NEXORA collection...</p>
          </section>
        }
      >
        <ProductCatalogue searchParams={searchParams} />
      </Suspense>

      <Link className="back-link" href="/">
        <span aria-hidden="true">←</span> Back to home
      </Link>
    </main>
  );
}
