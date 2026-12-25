import Link from "next/link";

import CartBadge from "@/components/store/cart-badge";

export default function SiteHeader() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" href="/" aria-label="NEXORA home">
          <span className="brand-mark">N</span>
          <span>
            NEXORA<span className="brand-period">.</span>
          </span>
        </Link>

        <nav className="main-nav" aria-label="Main navigation">
          <Link className="nav-link" href="/">
            Home
          </Link>
          <Link className="nav-link" href="/products">
            Products
          </Link>
          <Link className="nav-link" href="/#categories">
            Categories
          </Link>
        </nav>

        <div className="header-actions">
          <Link className="nav-link" href="/account">
            Account
          </Link>
          <CartBadge />
          <Link className="header-cta" href="/products">
            Explore store <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
