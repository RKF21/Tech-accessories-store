import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import RevealGroup from "@/components/motion/reveal-group";
import ProductCard from "@/components/store/product-card";
import { getActiveCategories, getActiveProducts } from "@/lib/products";

async function HomeContent() {
  await connection();

  const [categories, featuredProducts, latestProducts] = await Promise.all([
    getActiveCategories(),
    getActiveProducts({ sort: "featured", featuredOnly: true, take: 4 }),
    getActiveProducts({ sort: "newest", take: 4 }),
  ]);

  const productsToShow = featuredProducts.length > 0 ? featuredProducts : latestProducts;

  return (
    <main id="main-content">
      <section className="hero section-shell">
        <div className="hero-copy">
          <div className="announcement">
            <span className="status-dot" />
            THE NEXT GENERATION OF EVERYDAY TECH
          </div>

          <h1>
            Better tech.
            <br />
            <span>Sharper living.</span>
          </h1>

          <p className="hero-description">
            Thoughtfully selected tech accessories for your desk, your devices, and
            everywhere life takes you.
          </p>

          <div className="hero-actions">
            <Link className="button button-primary" href="/products">
              Explore collection <span aria-hidden="true">↗</span>
            </Link>
            <a className="button button-secondary" href="#categories">
              Discover categories
            </a>
          </div>

          <div className="hero-note">
            <span className="hero-note-line" />
            <p>DESIGNED FOR YOUR EVERYDAY. BUILT AROUND BETTER CHOICES.</p>
          </div>
        </div>

        <div className="hero-visual" aria-label="Abstract futuristic product artwork">
          <div className="hero-grid" />
          <div className="hero-orbit hero-orbit-one" />
          <div className="hero-orbit hero-orbit-two" />
          <div className="hero-core">
            <span className="hero-core-glow" />
            <span className="hero-core-shape" />
            <span className="hero-core-line" />
          </div>
          <div className="hero-index">
            <span>FIG. 001</span>
            <span>FORM / FUNCTION</span>
          </div>
          <div className="hero-side-label">NEXORA / OBJECTS FOR BETTER LIVING</div>
        </div>

        <div className="hero-bottom-label">
          <span>01 / CURATED TECHNOLOGY</span>
          <span>MADE FOR THE WAY YOU WORK & MOVE</span>
        </div>
      </section>

      <section className="category-section section-shell" id="categories">
        <div className="section-heading">
          <div>
            <p className="eyebrow">FIND YOUR NEXT ESSENTIAL</p>
            <h2>
              Technology, <span>considered.</span>
            </h2>
          </div>
          <Link className="text-link" href="/products">
            View all products <span aria-hidden="true">↗</span>
          </Link>
        </div>

        {categories.length > 0 ? (
          <RevealGroup className="category-grid">
            {categories.map((category, index) => (
              <Link
                className="category-item"
                href={`/products?category=${encodeURIComponent(category.slug)}`}
                key={category.slug}
              >
                <span className="category-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="category-name">{category.name}</span>
                <span className="category-arrow" aria-hidden="true">
                  ↗
                </span>
              </Link>
            ))}
          </RevealGroup>
        ) : (
          <div className="catalogue-empty">
            <h3>Categories are being prepared.</h3>
            <p>Explore the catalogue to see the products currently available.</p>
          </div>
        )}
      </section>

      <section className="featured-section section-shell" id="featured">
        <div className="section-heading">
          <div>
            <p className="eyebrow">THE STARTING LINEUP</p>
            <h2>
              Meet the <span>essentials.</span>
            </h2>
            <p className="section-description">
              A curated selection from the current NEXORA catalogue.
            </p>
          </div>
          <Link className="text-link" href="/products">
            Explore catalogue <span aria-hidden="true">↗</span>
          </Link>
        </div>

        {productsToShow.length > 0 ? (
          <RevealGroup className="product-grid">
            {productsToShow.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </RevealGroup>
        ) : (
          <div className="catalogue-empty">
            <h3>The collection is taking shape.</h3>
            <p>
              Products will appear here after they are added to the catalogue and marked
              active.
            </p>
            <Link className="button button-primary mt-5" href="/products">
              Browse catalogue
            </Link>
          </div>
        )}

        <p className="demo-disclaimer">
          Portfolio demonstration: catalogue data and delivery options are sample
          configuration, not live commercial offers.
        </p>
      </section>

      <section className="manifesto">
        <div className="manifesto-inner section-shell">
          <p className="eyebrow">OUR POINT OF VIEW / 001</p>
          <h2>
            Less noise.
            <br />
            <span>More intention.</span>
          </h2>
          <p>
            Useful technology should feel simple. We are building a more considered way to
            discover the small things that make a difference to your everyday setup.
          </p>
          <Link className="button button-light" href="/products">
            Discover the collection <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>
    </main>
  );
}

function HomeFallback() {
  return (
    <main id="main-content">
      <section
        className="section-shell min-h-[100svh] py-20"
        aria-busy="true"
        aria-live="polite"
      >
        <p className="eyebrow">NEXORA / YOUR EVERYDAY TECH</p>
        <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight sm:text-6xl">
          Preparing the collection.
        </h1>
        <p className="mt-4 text-sm text-[var(--muted)]">
          Loading current products and categories…
        </p>
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-2xl border border-[var(--border)] bg-white"
            >
              <div className="h-56 animate-pulse bg-[var(--border)] motion-reduce:animate-none" />
              <div className="space-y-3 p-5">
                <div className="h-3 w-1/3 animate-pulse rounded bg-[var(--border)] motion-reduce:animate-none" />
                <div className="h-5 w-3/4 animate-pulse rounded bg-[var(--border)] motion-reduce:animate-none" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--border)] motion-reduce:animate-none" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <HomeContent />
    </Suspense>
  );
}
