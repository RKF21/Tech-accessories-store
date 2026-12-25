# E-commerce Store Blueprint

**Last updated:** 8 November 2026  
**Project status:** Active development — Phase 4 checkout hardening is in progress. See `STATUS.md` for user-reported verification and remaining gates.  
**Working title:** NEXORA (working name only; final brand name and logo remain undecided)

## 1. Product vision

Build a premium-futuristic, Bangladesh-first e-commerce store for useful, well-presented tech accessories. The store should feel like a carefully designed brand, not a generic template. It must work end-to-end: customers should be able to discover products, understand what they are buying, add products to a cart, complete a test checkout, and review their orders. A store administrator should be able to manage products, stock, and orders.

The aim is a **production-minded portfolio application**. We will use professional security, accessibility, SEO, testing, and deployment practices, but we will not claim that it is safe to handle real customer payments until the real deployment, gateway onboarding, and security controls have been independently checked.

## 2. Confirmed direction and working assumptions

- **Product niche:** Tech accessories.
- **Initial market:** Bangladesh.
- **Currency:** Bangladeshi taka (BDT). Store prices as whole-taka integers in `priceTk` fields (e.g. `3490` means ৳3,490); do not convert to paisa. Format for display centrally.
- **Visual direction:** Premium futuristic — confident typography, carefully composed product imagery, restrained electric-blue/cyan accents, polished interaction details, and generous layout rhythm.
- **Business model:** Single-vendor store; not a multi-vendor marketplace.
- **Primary devices:** Mobile first, then tablet and desktop.
- **Catalogue starting point:** Chargers and cables, power banks, laptop stands and USB-C hubs, phone/earbud accessories, laptop sleeves and tech organizers.
- **Product claims:** Do not invent review counts, ratings, certifications, discounts, stock levels, or compatibility claims. Use clearly identified demo data until real data exists.
- **Brand name and logo:** Not decided yet.
- **Payment provider:** Not final. Start with a sandbox/simulated flow; evaluate a Bangladesh-appropriate gateway such as SSLCOMMERZ and verify current merchant onboarding requirements before production.
- **Delivery areas, fees, returns, warranty, and delivery times:** Keep configurable and confirm real business policies before launch. Do not invent promises.

## 3. Experience and visual direction

### Design principles

1. Build a recognizable visual identity rather than copying a generic AI-generated storefront.
2. Use a light or neutral product-shopping surface for readable product information, balanced with ink/navy sections and a few futuristic blue/cyan accents. Avoid putting every element in a glowing card or making every page dark.
3. Product photography is a primary design element. Use consistent, licensed or purpose-created imagery; avoid broken links and mismatched product photos.
4. Keep animation purposeful and quick. Prefer CSS for small interactions; use GSAP only where it materially improves the experience.
5. Design accessible keyboard, focus, contrast, reduced-motion, loading, empty, and error states from the beginning.
6. Make the mobile experience excellent first, then adapt it to larger screens.

### Provisional design tokens

These are starting tokens, not irreversible choices. Review them in the first visual prototype.

- Ink: `#08111F`
- Deep navy: `#101D33`
- Electric blue: `#2A5BE0`
- Cyan accent: `#65E5FF`
- Main page surface: `#F5F7FB`
- Card surface: `#FFFFFF`
- Main text: `#111827`
- Muted text: `#667085`

Use a restrained palette. Check contrast before approving combinations. Use a consistent font system, preferably through `next/font`, rather than loading several unrelated fonts.

## 4. Main customer and admin journeys

### Customer

1. Open the storefront and discover products or categories.
2. Search, sort, and filter the catalogue. Filter selections should be represented in the URL so results can be bookmarked/shared.
3. Open a product page, view images/details, select an available variant or compatible option if applicable, and check truthful stock/delivery information.
4. Add items to a guest cart. The cart should update promptly but the server remains authoritative for prices and availability.
5. Optionally create an account or sign in. When signing in, merge the guest cart without duplicating items or trusting client-provided prices.
6. Enter delivery information, review the final total, select an available payment method, and submit checkout.
7. See order confirmation and later access order history/status when signed in.

### Administrator

1. Sign in with an authorized admin account.
2. Create/edit/unpublish products and variants.
3. Update stock and inspect low-stock items.
4. Review orders and update only permitted fulfilment statuses.
5. See a basic order/inventory overview. Add richer analytics only after core operations are reliable.

## 5. Planned routes and pages

Final route names may be adjusted during implementation, but keep their purpose clear.

- `/` — home/brand landing page, featured categories and selected products.
- `/products` — all products with search, sorting, and filters.
- `/categories/[slug]` — category listing.
- `/products/[slug]` — product details, gallery, variant/compatibility selection, stock, delivery/return information.
- `/search` — searchable results if separate from `/products`.
- `/cart` — cart contents, quantity controls, totals and delivery threshold.
- `/checkout` — customer details, delivery options, final server-computed total, and payment choice.
- `/checkout/success`, `/checkout/cancel` — customer-facing payment-return pages; these must **not** independently mark an order paid.
- `/sign-in`, `/sign-up`, `/forgot-password` — authentication pages.
- `/account`, `/account/orders`, `/account/orders/[orderId]`, `/account/addresses` — protected customer pages.
- `/admin`, `/admin/products`, `/admin/orders`, `/admin/inventory` — role-protected management pages.
- `/shipping`, `/returns`, `/privacy`, `/terms`, `/contact` — policy/contact pages; legal and business wording must be confirmed before launch.
- `/sitemap.xml` and `/robots.txt` — SEO support.
- A payment notification route such as `/api/payments/sslcommerz/ipn` if SSLCOMMERZ is selected.

## 6. Technology direction

Use current stable versions at setup, verify compatibility in official documentation, and pin exact versions in the lockfile. Do not upgrade major versions casually during a phase.

- **Framework:** Next.js App Router, currently targeting stable Next.js 16.x. Use `proxy.ts` rather than legacy `middleware.ts` naming for Next.js 16.
- **Language:** TypeScript with strict checking. Explain unfamiliar TypeScript briefly in simple Bangla when it matters.
- **UI:** Tailwind CSS v4 and shadcn/ui, with custom design rather than stock component styling.
- **Motion:** CSS for small interactions; GSAP/ScrollTrigger for selected high-value interactions only.
- **Database:** PostgreSQL, preferably a managed service whose region, cost, backup, and connection model suit the deployment.
- **ORM:** Prisma. Confirm the current stable major version at setup; use the matching generator, configuration, and PostgreSQL driver adapter documented for that version. Do not copy older tutorial syntax blindly.
- **Validation:** Zod on the server for form input, route/action arguments, and environment variables.
- **Authentication:** Better Auth is the current candidate; confirm its version and schema/integration compatibility before implementation.
- **Payment:** Sandbox/simulated payment first. SSLCOMMERZ is the leading Bangladesh-oriented candidate, subject to merchant onboarding and current API review. Keep payment logic in a small module, not a speculative framework.
- **Email:** Add a provider such as Resend only when order/account emails are implemented; configure sending-domain authentication before production.
- **Rate limiting and monitoring:** Select tools when the endpoints/features that need them exist. Never add secrets to `NEXT_PUBLIC_` variables.
- **Testing:** Vitest for business logic; Playwright for important browser journeys; accessibility automation plus manual keyboard checks.
- **CI:** Run type-check, lint, unit tests, and selected build/e2e checks on pull requests or before phase completion.

### Next.js caching note

At scaffold time, inspect the `next.config` created by the selected stable version. We plan to use Cache Components if enabled/selected, including `'use cache'`, `cacheLife()` and appropriate `Suspense` boundaries. Do not mix caching models or paste `dynamic`/`revalidate` exports from an older tutorial without checking compatibility. Never cache personalized cart, address, or order data in a way that could leak between customers. Checkout must always recompute authoritative prices and inventory on the server.

### Current implementation baseline (8 November 2026)

The following is the observed local application baseline, not a claim that the entire blueprint has been completed:

- Next.js `16.4.2`, React `19.3.0`, TypeScript strict, Tailwind CSS v4, and pnpm `12.9.1`.
- Prisma `7.10.1` with PostgreSQL and `@prisma/adapter-pg`; `DIRECT_URL` is used for migrations and `DATABASE_URL` for runtime access.
- `next.config.ts` enables `cacheComponents`, `partialPrefetching`, and `reactCompiler`. Follow the Cache Components rendering model consistently; the DB-backed product catalogue uses a `Suspense` boundary and `connection()` in its async catalogue component.
- The current schema has `Category` and `Product` models, a `ProductStatus` enum, whole-taka integer prices, and seeded demo catalogue data (3 categories and 4 products).
- The application includes database-backed home/catalogue/product-detail routes, URL-backed search/filter/sort, guest and customer carts, Better Auth account/recovery flows, checkout with simulated payment, order history, order snapshots, inventory reservation/expiry logic, and Prisma migrations. The 8 November handoff adds a shared header/footer, database-backed home catalogue, saved-address management, and auth/cart UI fixes; these new changes still require local verification.
- The current uploaded snapshot does **not** yet contain the planned admin product/order/inventory operations, AI shopping assistant, product image upload/storage, hosted scheduler, production monitoring/backup setup, or deployment configuration. See `STATUS.md` for the complete boundary.
- Earlier local runs reported migration, Prisma generation, typecheck, lint and build success at relevant points, and the user reported selected browser tests passing. Those results do not prove the new 8 November handoff changes pass; run the current `SETUP.md` checks after applying the archive.

## 7. Proposed project structure

Start with a small but clear feature-based structure. Create folders as their features arrive; do not create empty files for every future idea.

```text
shop/
├── BLUEPRINT.md
├── DECISIONS.md
├── STATUS.md
├── CHECKLIST.md
├── package.json
├── next.config.ts
├── proxy.ts                       # only if/where request-level checks help
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
└── src/
    ├── app/
    │   ├── (store)/               # storefront routes and shared store layout
    │   ├── (auth)/                 # sign-in/sign-up routes
    │   ├── checkout/
    │   ├── account/
    │   ├── admin/
    │   ├── api/payments/           # provider notifications when implemented
    │   ├── sitemap.ts
    │   └── robots.ts
    ├── components/
    │   ├── ui/                     # shadcn/ui primitives
    │   ├── layout/
    │   └── motion/
    ├── features/
    │   ├── catalog/
    │   ├── cart/
    │   ├── checkout/
    │   ├── orders/
    │   ├── admin/
    │   └── assistant/              # added later
    └── lib/
        ├── db.ts
        ├── env.ts
        ├── money.ts
        ├── auth.ts
        ├── rate-limit.ts
        └── payments/
```

Keep the implementation intentionally simple. For example, server-side database queries belong in server-only modules; mutations use Server Actions or Route Handlers as appropriate, validate their input, and perform authorization inside the operation. `proxy.ts` can provide an extra early redirect/check but is not the only security boundary.

## 8. Initial data model (conceptual)

The schema will be designed and reviewed before migrations. Likely concepts include:

- Product and Category
- ProductVariant/SKU where a product has selectable options
- ProductImage
- Cart and CartItem, allowing a guest cart and later an optional user association
- Customer address
- Order and OrderItem snapshots
- PaymentTransaction/PaymentAttempt with provider reference and status
- Inventory movement or auditable stock changes where useful
- Authentication/session tables required by the chosen auth library
- Admin/audit records for sensitive inventory/order changes

Store money as whole-taka integers in the existing `priceTk` convention (for example, `3490` = ৳3,490); do not convert to paisa without an explicit migration decision. Centralize formatting/calculation. Store an order's product title, selected variant, unit price and quantity as a snapshot so later product edits do not rewrite order history. Add only fields the actual requirements justify.

## 9. Security rules (apply from the beginning)

1. The browser submits product identifiers and quantities, never trusted totals. The server reads current prices and calculates discounts, shipping, and totals.
2. Every query/mutation that handles private data checks the current session and resource ownership. Admin operations also check the admin role on the server.
3. Validate server-side input with Zod. Treat all route params, search params, cookies, form data, webhook inputs, and AI prompts as untrusted.
4. A payment return/success URL is not proof of payment. Verify the provider notification and transaction through its documented validation mechanism before marking an order paid.
5. Make webhook processing idempotent: repeated notifications must not duplicate payment or fulfilment actions.
6. Update stock atomically/transactionally to prevent overselling. Re-check stock when an order is placed.
7. Use hosted checkout when practical so raw card data does not pass through our app. Never store card numbers or CVVs.
8. Keep credentials server-side, validate environment configuration, rotate exposed keys, and never commit `.env` or real database credentials.
9. Rate-limit sensitive endpoints (authentication, checkout, search, AI) where appropriate; log useful security events without logging secrets or unnecessary personal data.
10. Use safe errors, secure cookie/session defaults, appropriate security headers and a tested Content Security Policy. Do not add a strict CSP blindly before checking required resources.
11. Use least privilege for database/gateway credentials. Set up production backups and test how restoration works.
12. Treat the AI assistant as read-only initially. It can search actual published catalog data but cannot change prices, stock, carts, payments or orders. Apply rate/spend caps and defend against prompt injection.

## 10. SEO, accessibility, performance and content quality

### SEO

- Unique title and description per important page, Open Graph/social metadata, canonical rules for filtered pages where appropriate, sitemap and robots.
- Valid Product/Offer/Breadcrumb structured data based on real catalogue values and BDT currency.
- Correct image alt text, sensible headings, crawlable product/category links, descriptive slugs and useful product copy.
- Do not generate fake ratings/review structured data or index endless filter combinations.

### Accessibility

- Aim for WCAG 2.2 AA as a target, not an unverified claim.
- Keyboard-accessible navigation, filters, dialogs, cart controls and checkout; visible focus; labels and helpful validation errors; sufficient contrast; sensible screen-reader announcements.
- Respect `prefers-reduced-motion`; animations must not block interaction or create discomfort.
- Automated axe checks help but do not replace manual keyboard and screen-reader review.

### Performance

- Prefer Server Components and server-side data access by default. Use Client Components only when interactive state/browser APIs are needed.
- Use optimized images, responsive `sizes`, appropriate dimensions/aspect ratios, and avoid loading large motion libraries on every route.
- Measure on mobile and desktop with Lighthouse and real browser testing.
- Target good Core Web Vitals: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 at the 75th percentile where measurement data is available. These are targets, not guarantees.

## 11. Delivery phases and completion gates

Security, accessibility and testing are continuous responsibilities—not a final-only phase.

### Phase 0 — Foundation and visual prototype

- Scaffold the app with compatible stable versions and commit the lockfile.
- Agree on a brand name, design tokens, layout, key user journeys and product-data assumptions.
- Set up environment validation, database connection, Prisma schema/migrations/seed data, lint/typecheck and CI checks.
- Build a responsive home/catalog prototype with believable demo data and consistent imagery.

**Gate:** Clean install, type-check, lint and build pass; database/migrations work; design direction approved at mobile and desktop widths; no secrets committed.

### Phase 1 — Catalog and SEO

- Category and product listing, product details, variants/compatibility, search/filter/sort stored in URL, loading/empty/error states.
- Metadata, canonical strategy, sitemap/robots and structured data.

**Gate:** Search/filter links reproduce the state; invalid slugs return a not-found response; metadata and structured data match database content.

### Phase 2 — Guest cart

- Add/remove/update item, quantity validation, subtotal and shipping estimate, persistent guest cart, responsive cart drawer/page, optimistic feedback.
- Server validates products, availability and all totals.

**Gate:** Tampered client prices are ignored; invalid quantities and unavailable products are rejected; cart state works on refresh and supported navigation.

### Phase 3 — Accounts and cart merge

- Registration, login, verification/reset flows as supported, session handling, account pages and protected orders.
- Merge guest cart on login without double-counting or trusting stale prices.

**Gate:** Unauthenticated, wrong-user and non-admin access tests fail safely; session and reset flows work; cart merge is tested.

### Phase 4 — Checkout, orders and payment sandbox

- Delivery details, configurable fees/areas, final server-calculated total, order snapshots, payment session, notification validation and customer confirmation.
- Add Cash on Delivery only if included in the agreed business rules; start with a sandbox/simulated payment method.

**Gate:** Test successful, failed, cancelled, forged, repeated and delayed notifications; order cannot become paid from the return page alone; stock/order/payment transitions are consistent.

### Phase 5 — Admin and operations

- Product/variant CRUD, stock controls, order management, role checks and audit trail for sensitive changes.

**Gate:** Non-admin access is denied server-side; invalid stock/order transitions are rejected; important changes are auditable.

### Phase 6 — Differentiators

- Read-only AI shopping assistant grounded in catalog data, rate/spend caps, basic order/inventory dashboards, selected product/cart animations, and useful email notifications.
- Add abandoned-cart messaging only with appropriate consent/privacy handling and after core order/email delivery is stable.

**Gate:** AI cannot perform mutations or invent current price/stock; limits and failure states are tested; motion respects reduced-motion preferences.

### Phase 7 — Release-readiness review

- Full unit/integration/e2e suite, accessibility review, mobile/responsive review, performance measurements, security checklist, monitoring, backups/restore exercise, deployment and environment setup.
- Confirm local payment onboarding, real delivery/refund/warranty policies, applicable legal/tax requirements, and commercial hosting terms before real sales.

**Gate:** All critical checks pass, open risks are documented, test payment flows are separated from live credentials, and a rollback/recovery plan exists. Production readiness must be verified in the actual hosting/provider environment.

## 12. Current official references

Version-sensitive decisions must be rechecked at implementation time.

- Next.js release notes: https://nextjs.org/blog
- Next.js Cache Components: https://nextjs.org/docs/app/getting-started/partial-prerendering
- Next.js authentication/data access guidance: https://nextjs.org/docs/app/guides/authentication
- Prisma ORM docs: https://www.prisma.io/docs/orm
- Better Auth Next.js integration: https://better-auth.com/docs/integrations/next
- SSLCOMMERZ developer documentation: https://developer.sslcommerz.com/docs.html
- Tailwind CSS: https://tailwindcss.com/docs
- Web Content Accessibility Guidelines: https://www.w3.org/TR/WCAG22/
- Core Web Vitals: https://web.dev/articles/vitals


## 13. Handoff update — 8 November 2026

The latest handoff archive includes:
- A shared site header/footer rendered once from the root layout.
- A database-backed homepage catalogue rather than hardcoded featured demo products.
- Account saved-address create/remove UI; the existing checkout action verifies that a selected address belongs to the signed-in user.
- Authentication/cart UX fixes: sign-in navigation is not blocked by cart-merge failure, and sign-out immediately clears account cart state before restoring only local guest items.
- A sanitized `.env.example` and saved-address validation test.

The uploaded project snapshot does not yet contain the planned admin dashboard or AI shopping assistant. The admin role model, media storage and AI provider should be designed and implemented as their own reviewed phases; no real AI/payment secret is included in this handoff.
