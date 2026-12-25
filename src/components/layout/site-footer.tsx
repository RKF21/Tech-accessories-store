import Link from "next/link";

const FOOTER_LINKS = [
  { href: "/shipping", label: "Shipping" },
  { href: "/returns", label: "Returns" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/contact", label: "Contact" },
];

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner section-shell">
        <Link className="brand footer-brand" href="/" aria-label="NEXORA home">
          <span className="brand-mark">N</span>
          <span>
            NEXORA<span className="brand-period">.</span>
          </span>
        </Link>
        <p>Thoughtful tech for everyday life.</p>
        <nav aria-label="Store information" className="footer-links">
          {FOOTER_LINKS.map(({ href, label }) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
        </nav>
        <span className="footer-copyright">© NEXORA · Portfolio demonstration</span>
      </div>
    </footer>
  );
}
