import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main-content" className="section-shell min-h-[60svh] py-20">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 text-4xl font-semibold">Page not found</h1>
      <p className="mt-3 max-w-xl text-[var(--muted)]">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <Link href="/products" className="button button-primary mt-7">
        Browse products
      </Link>
    </main>
  );
}
