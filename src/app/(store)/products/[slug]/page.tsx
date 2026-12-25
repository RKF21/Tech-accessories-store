import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { formatMoney } from "@/lib/demo-products";
import { getAdminUser } from "@/lib/admin-auth";
import {
  getActiveProductBySlug,
  getActiveProductSlugs,
  getProductStock,
} from "@/lib/products";
import { getSiteUrl } from "@/lib/site-url";
import AddToCartButton from "@/components/store/add-to-cart-button";
import ProductGallery from "@/components/store/product-gallery";

type ProductPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  return (await getActiveProductSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getActiveProductBySlug(slug);

  if (!product) {
    return {
      title: "Product Not Found",
      robots: {
        index: false,
        follow: true,
      },
    };
  }

  const siteUrl = getSiteUrl();
  const canonicalUrl = new URL(
    `/products/${encodeURIComponent(product.slug)}`,
    siteUrl,
  ).toString();

  const description = (product.summary?.trim() || product.description).slice(0, 155);

  return {
    title: product.name,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${product.name} | NEXORA`,
      description,
      url: canonicalUrl,
      siteName: "NEXORA",
      type: "website",
      locale: "en_BD",
      ...(product.images.length > 0
        ? { images: [{ url: product.images[0].src, alt: product.images[0].alt }] }
        : {}),
    },
  };
}

type Product = NonNullable<Awaited<ReturnType<typeof getActiveProductBySlug>>>;

/** Live stock + add-to-cart, streamed so the rest of the page can be cached. */
async function Availability({ product }: { product: Product }) {
  const [stockQuantity, admin] = await Promise.all([
    getProductStock(product.id),
    getAdminUser(),
  ]);
  const inStock = stockQuantity > 0;

  const productUrl = new URL(
    `/products/${encodeURIComponent(product.slug)}`,
    getSiteUrl(),
  ).toString();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.summary?.trim() || product.description,
    sku: product.sku,
    ...(product.images.length > 0
      ? { image: product.images.map((image) => image.src) }
      : {}),
    category: product.category.name,
    brand: { "@type": "Brand", name: "NEXORA" },
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "BDT",
      price: product.priceTk,
      availability: inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  return (
    <>
      {admin && (
        <Link
          href={`/admin/products/${product.id}`}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium hover:border-[var(--blue)]"
        >
          ✎ Edit this product
        </Link>
      )}
      <script
        type="application/ld+json"
        // Escape "<" so product text cannot close the script tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <p
        className={`mt-4 flex items-center gap-2 text-sm ${
          inStock ? "text-emerald-700" : "text-[var(--muted)]"
        }`}
      >
        <span aria-hidden="true">{inStock ? "●" : "○"}</span>
        {inStock ? `${stockQuantity} available` : "Currently out of stock"}
      </p>

      <div className="mt-7">
        <AddToCartButton productId={product.id} disabled={!inStock} />
        <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
          Delivery and payment options are shown at checkout.
        </p>
      </div>
    </>
  );
}

function AvailabilityFallback() {
  return (
    <div
      aria-busy="true"
      className="mt-4 h-24 animate-pulse rounded-xl bg-[var(--border)]"
    />
  );
}

function ProductDetail({ product }: { product: Product }) {
  const hasDiscount =
    product.compareAtPriceTk !== null && product.compareAtPriceTk > product.priceTk;

  return (
    <main
      id="main-content"
      className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pb-24 lg:px-8"
    >
      <nav
        aria-label="Breadcrumb"
        className="mb-8 flex flex-wrap items-center gap-2 text-sm text-zinc-500"
      >
        <Link
          className="rounded-sm hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-4"
          href="/"
        >
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          className="rounded-sm hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-4"
          href="/products"
        >
          Products
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="text-[var(--muted)]">
          {product.name}
        </span>
      </nav>

      <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-2 md:gap-12 lg:gap-16">
        {product.images.length > 0 ? (
          <ProductGallery images={product.images} name={product.name} />
        ) : (
          <div
            aria-hidden="true"
            className="product-art relative min-h-[320px] overflow-hidden rounded-2xl border border-white/10 sm:min-h-[420px] lg:min-h-[500px]"
          >
            <span className="art-orbit" />
            <span className="art-device" />
            <span className="art-detail" />
            <span className="art-caption">NEXORA / PRODUCT</span>
          </div>
        )}

        <section className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
            {product.category.name}
          </p>

          <h1 className="mt-3 break-words text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            {product.name}
          </h1>

          {product.summary && (
            <p className="mt-5 text-base leading-7 text-[var(--muted)]">
              {product.summary}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {formatMoney(product.priceTk)}
            </span>

            {hasDiscount && (
              <span className="text-base text-zinc-500 line-through">
                <span className="sr-only">Original price: </span>
                {formatMoney(product.compareAtPriceTk!)}
              </span>
            )}
          </div>

          <Suspense fallback={<AvailabilityFallback />}>
            <Availability product={product} />
          </Suspense>

          <div className="mt-8 border-t border-white/10 pt-6">
            <h2 className="text-lg font-semibold">Product details</h2>
            <p className="mt-3 whitespace-pre-line break-words text-sm leading-7 text-[var(--muted)] sm:text-base">
              {product.description}
            </p>
          </div>

          <dl className="mt-6 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            <div className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)] gap-4 py-4 text-sm">
              <dt className="text-[var(--muted)]">Category</dt>
              <dd className="break-words text-right">{product.category.name}</dd>
            </div>

            <div className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)] gap-4 py-4 text-sm">
              <dt className="text-[var(--muted)]">Product code</dt>
              <dd className="break-words text-right">{product.sku}</dd>
            </div>
          </dl>

          <Link
            href="/products"
            className="mt-6 inline-flex items-center gap-2 rounded-sm text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            <span aria-hidden="true">←</span>
            Back to all products
          </Link>
        </section>
      </div>
    </main>
  );
}

async function ProductContent({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getActiveProductBySlug(slug);
  if (!product) notFound();

  return <ProductDetail product={product} />;
}

export default function ProductPage({ params }: ProductPageProps) {
  return (
    <Suspense
      fallback={
        <main
          id="main-content"
          aria-busy="true"
          className="mx-auto min-h-[100svh] w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8"
        >
          <div className="mt-10 grid gap-8 lg:grid-cols-2">
            <div className="aspect-square animate-pulse rounded-2xl bg-[var(--border)]" />
            <div className="grid content-start gap-4">
              <div className="h-4 w-32 animate-pulse rounded bg-[var(--border)]" />
              <div className="h-10 w-3/4 animate-pulse rounded bg-[var(--border)]" />
              <div className="h-8 w-40 animate-pulse rounded bg-[var(--border)]" />
            </div>
          </div>
        </main>
      }
    >
      <ProductContent params={params} />
    </Suspense>
  );
}
