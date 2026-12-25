# Technical and Product Decisions

**Last updated:** 8 November 2026  
**Purpose:** Shared decision record for ChatGPT, Claude and the local repository.

Use these labels:
- **CONFIRMED** — chosen or implemented for this project.
- **PROVISIONAL** — current direction; may change after review.
- **DEFERRED** — decide when the relevant feature is ready.
- **NOT VERIFIED** — must not be treated as complete until checked.

## Product and experience

| Decision | Status | Notes |
|---|---|---|
| Product niche | CONFIRMED | Tech accessories. |
| Primary market | CONFIRMED | Bangladesh first. |
| Currency storage | CONFIRMED | Whole-taka integers: `priceTk: 3490` means ৳3,490. Do not convert to paisa unless an explicit future migration decision is made. |
| Currency display | CONFIRMED | Centralize BDT formatting with thousands separators. |
| Visual direction | CONFIRMED | Premium futuristic, refined and useful; avoid generic glowing-card overload and gratuitous animation. |
| Business model | PROVISIONAL | Single-vendor store; no marketplace/subscriptions in initial scope. |
| Working name | PROVISIONAL | NEXORA; brand name and logo are not final. |
| Initial catalogue | PROVISIONAL | Charging/power, desk/productivity, mobile accessories, tech/travel organization. Seed data is demonstration content only. |
| Product claims | CONFIRMED | Do not invent ratings, reviews, certifications, discounts, stock, or compatibility. Clearly identify demo data. |
| Guest cart | IMPLEMENTED — USER VERIFIED | Guest shopping uses localStorage for product IDs/quantities; customer carts persist in PostgreSQL after sign-in. User reported guest-cart flows and account A/B isolation/sign-out behavior working. |
| Payments | CONFIRMED DEVELOPMENT LIMIT | Simulated/sandbox flow first. No live charges or live payment integration during current development. |
| Cash on Delivery | CONFIRMED (enabled by default; `ENABLE_COD=false` disables) | Order is CONFIRMED at once; payment PENDING until an admin records delivery. Business rules (area limits, fake-order handling) still to be agreed. |

## Implemented technology baseline

| Area | Current decision/state | Notes |
|---|---|---|
| Package manager | CONFIRMED | pnpm `12.9.1`; use pnpm consistently and retain the lockfile. |
| Framework | IMPLEMENTED | Next.js `16.4.2`, App Router. Re-check security patches before deployment. |
| UI runtime | IMPLEMENTED | React `19.3.0`. |
| Language | IMPLEMENTED | TypeScript strict. |
| Styling | IMPLEMENTED | Tailwind CSS v4. shadcn/ui is not confirmed as installed/used; add only when useful and compatibility is verified. |
| Rendering/cache | IMPLEMENTED | `cacheComponents`, `partialPrefetching`, and `reactCompiler` enabled in `next.config.ts`. DB-backed catalogue uses `Suspense` and `connection()` for request-time work. Do not mix incompatible caching patterns from older tutorials. |
| Database | IMPLEMENTED | PostgreSQL, using Supabase in the current development setup. Production region, costs, backups and connection/pooling strategy remain to be reviewed. |
| ORM | IMPLEMENTED | Prisma `7.10.1`, generated client under `src/generated/prisma`, PostgreSQL adapter `@prisma/adapter-pg`. |
| Database URLs | IMPLEMENTED | `DIRECT_URL` for Prisma migrations/config; `DATABASE_URL` for runtime. Keep values private. |
| Server-side DB module | IMPLEMENTED | `src/lib/prisma.ts` imports `server-only` and reuses a Prisma client in development. |
| Site base URL | IMPLEMENTED | `src/lib/site-url.ts` centralizes the site origin. `SITE_URL` must be set to the real HTTPS domain in production; never deploy with localhost or a placeholder domain. |
| Validation | PLANNED | Use Zod for server inputs and environment validation where appropriate; do not assume it is already implemented. |
| Authentication | IMPLEMENTED — VERIFY LOCALLY | Better Auth `1.7.14` with Prisma adapter; email/password, email verification requirement, session lookup and sign-out are implemented. Full Phase 3 verification is still open. |
| Email | IMPLEMENTED — DELIVERY NOT VERIFIED | Resend `6.37.0` is wired for verification and password-reset messages. Sender-domain authentication and real recipient delivery are not verified; `onboarding@resend.dev` is testing-only. |
| Rate limiting / monitoring | DEFERRED | Choose when protected endpoints and operational needs exist. |
| Tests / CI | NOT VERIFIED | Typecheck, lint and production build have been reported passing locally at relevant points. Automated unit/e2e tests and CI/Linux are not verified. |

## Catalogue and SEO decisions

| Decision | Status | Notes |
|---|---|---|
| Product data source | IMPLEMENTED — HANDOFF VERIFY LOCALLY | `/products`, `/products/[slug]`, and the updated home page read active product/category data from PostgreSQL. Home now prefers featured products and falls back to the four newest active products. |
| Product URL | CONFIRMED | Use unique product slugs at `/products/[slug]`. Invalid slugs should return a real not-found response; final HTTP 404 verification remains pending. |
| Catalogue URL state | IMPLEMENTED | Search, category filter and sorting are represented in URL search parameters so the state can be refreshed/shared. Main flows were reported working by the user. |
| Canonical URLs | IMPLEMENTED | Catalogue canonical points to the preferred catalogue URL; each product page uses its own product canonical URL. Filter/sort combinations should not create an uncontrolled set of indexable duplicates. |
| Metadata and Open Graph | IMPLEMENTED | Page title/description and Open Graph fields are set for sharing/search previews. Preview rendering still depends on social platforms and their caches. |
| Robots and sitemap | IMPLEMENTED | `src/app/robots.ts` and `src/app/sitemap.ts` generate the respective SEO endpoints. Robots rules are crawl guidance, not access control/security. |
| Product JSON-LD | IMPLEMENTED | Product structured data is generated from catalogue values and uses BDT currency. Rich results are not guaranteed by adding JSON-LD alone. |
| SEO verification | USER-REPORTED PASS | User reported five checks passing: catalogue canonical, product metadata/canonical, JSON-LD values, sitemap active-product URLs, and robots output. Recheck after material SEO changes and after deployment. |

## Phase 2 — Guest cart implementation rules

1. Keep the cart usable without an account.
2. The server/database is authoritative for product prices and stock; never trust prices or totals submitted by the browser.
3. Validate product identity and quantity on every mutation.
4. Handle discontinued, archived, deleted, and out-of-stock products without silently charging stale prices.
5. Keep cart mutation logic in a small server-side module with clear input/output types.
6. Avoid introducing authentication, payment provider integration, or checkout complexity into the guest-cart phase.
7. **Phase 2 decision:** store only product IDs and quantities in browser `localStorage`; do not add cart tables/migrations yet. On cart hydration, add, and quantity changes, Server Actions re-read current active product prices and stock from PostgreSQL. The client does not persist authoritative prices or totals. This is a guest-cart convenience layer, not an order or inventory reservation.
8. Do not claim race-condition or concurrency safety until the implementation and relevant tests demonstrate it.

### Guest cart persistence decision (Phase 2)

| Decision | Status | Notes |
|---|---|---|
| Guest cart persistence | IMPLEMENTED — VERIFY LOCALLY | `localStorage` contains product IDs and quantities only. Cart snapshots are reconciled against active products through server actions. No schema migration is added in this phase. |
| Quantity policy | IMPLEMENTED — VERIFY LOCALLY | Positive integer quantity, maximum 20 units per product, capped to current stock. Server-side validation remains authoritative. |
| Price source | CONFIRMED | Server actions read price and stock from PostgreSQL. Do not accept browser-provided prices or totals. Revalidation at checkout must be implemented separately. |
| Limitations | OPEN | localStorage is browser/device-specific and can be cleared; cart is not shared across devices. No rate limiting or automated tests are added yet. Cart operations do not reserve stock. |

## Architecture and security rules

1. Keep database access in server-only modules. Prefer Server Components unless browser state or event handlers are required.
2. Treat Server Actions and Route Handlers as public endpoints. Validate inputs and perform authorization inside every mutation; UI visibility or a proxy check is not sufficient.
3. Return minimal DTOs to client components; do not expose private database fields.
4. Recalculate price, stock, discounts and shipping on the server.
5. Payment return URLs are not proof of payment. Verify provider transactions/notifications through the provider's documented server-side mechanism before marking an order paid.
6. Make payment notifications idempotent and stock/order updates transactional.
7. Never store raw card data. Prefer provider-hosted checkout where practical.
8. Keep credentials server-side; never commit `.env` or expose secrets through `NEXT_PUBLIC_` variables.
9. Cache only appropriate public catalogue data. Never allow personalized cart, address or order data to leak through shared caching.
10. Use safe errors, least-privilege credentials, rate limiting where appropriate, and logs that do not contain secrets or unnecessary personal data.
11. No code is assumed secure because it compiles.

## Deferred decisions

- Final brand name/logo and product photography.
- Whether to install/use shadcn/ui and GSAP for specific interactions.
- Final hosting provider, database region, backups and pooling configuration.
- Authentication library/version and account recovery/verification requirements.
- Payment provider, COD rules, delivery zones/fees, returns, warranty, tax and legal wording.
- Email, analytics, rate limiting, monitoring and AI-provider/cost limits.
- Whether to migrate from localStorage to server-side guest carts/cookie identifiers after evaluating persistence and abuse requirements.

## Verification notes

Reported passing at relevant points in the local environment: Prisma migration deployment/status, Prisma Client generation, seed command, TypeScript check, lint, and a production build. The user also reported the primary catalogue flows and five SEO checks passing. The invalid-slug HTTP 404 check, responsive/accessibility review, Git secret-tracking verification, automated tests, CI/Linux and deployment checks remain open. These checks do not establish production readiness.

## References

- Next.js release notes: https://nextjs.org/blog
- Next.js Cache Components: https://nextjs.org/docs/app/getting-started/partial-prerendering
- Next.js authentication/data access: https://nextjs.org/docs/app/guides/authentication
- Prisma ORM: https://www.prisma.io/docs/orm
- Better Auth Next.js integration: https://better-auth.com/docs/integrations/next
- SSLCOMMERZ developer documentation: https://developer.sslcommerz.com/docs.html
- WCAG 2.2: https://www.w3.org/TR/WCAG22/


## Phase 3 — Accounts and customer cart (current)

| Decision | Status | Notes |
|---|---|---|
| Auth provider | IMPLEMENTED — VERIFY LOCALLY | Better Auth `1.7.14` with Prisma adapter and PostgreSQL. No social login is in scope. |
| Sign-up/sign-in | IMPLEMENTED — VERIFY LOCALLY | Email/password only; password length 8–128; email verification is required before sign-in. |
| Email provider | IMPLEMENTED — DELIVERY NOT VERIFIED | Resend sends verification and password-reset messages. Never treat an API acceptance response as proof of inbox delivery. A verified sending domain is required before production. |
| Duplicate signup response | CONFIRMED SECURITY TRADE-OFF | Keep the response generic to reduce account enumeration. Do not tell an unauthenticated visitor whether an email belongs to an account. Offer sign-in guidance in the generic notice. |
| Session policy | IMPLEMENTED — REVIEW | Seven-day session lifetime and one-day update age are configured. Confirm cookie flags and production HTTPS behavior in a deployed environment. |
| Rate limiting | IMPLEMENTED — DEPLOYMENT LIMITATION | Better Auth global and auth-route limits are configured. Confirm behavior for the installed version; in-memory limits are not shared across multiple app instances. Use a shared store before multi-instance production. |
| Customer cart | IMPLEMENTED — USER VERIFIED | Authenticated cart data is stored per user in PostgreSQL. Guest cart merge happens after sign-in; client storage is cleared only after a successful merge. User reported account A/B isolation and sign-out cart switching working. |
| Password recovery UI | IMPLEMENTED — USER VERIFIED | `/forgot-password` and `/reset-password` are implemented; user confirmed valid reset and invalid/expired token handling. |
| Email verification | IMPLEMENTED — USER VERIFIED | User confirmed registration and email verification flow. Production sender-domain verification remains open. |

### Phase 3 security and correctness notes

- Treat all Server Actions as public endpoints; session ownership must be checked inside each action.
- Generic signup messaging is intentional. The frontend must not claim that an account was definitely created or that an email was definitely delivered.
- Email delivery failures are logged by category/name only; do not log tokens, verification URLs, passwords, API keys or full provider payloads.
- The guest-cart merge adds quantities to the existing customer cart. It is not inherently idempotent if the same merge request is submitted twice. The current UI flow clears local guest storage after success, but duplicate/concurrent request behavior still needs a focused test.
- Before production, verify shared rate limiting, email sender authentication, session cookie settings, password recovery, and cross-user authorization.



## Phase 3 implementation decisions — user-confirmed complete
- Use Zod schemas shared by client authentication forms; validate required server auth environment variables.
- Password reset revokes existing sessions and uses a one-hour reset token lifetime.
- Guest-cart merge uses a persistent browser UUID and a unique `(cartId, mergeKey)` database receipt written in the same transaction as cart changes.
- User confirmed the authentication, recovery, merge retry, account isolation, migration, Prisma generation, typecheck, lint and production build checks passed.
- Production sender-domain verification, shared rate limiting and HTTPS cookie review remain release-hardening tasks, not reasons to reopen the completed Phase 3 implementation.


## Phase 4 decisions — 3 November 2026

- **Checkout access:** CONFIRMED — signed-in customers only for initial release; guest cart is preserved until the customer signs in and proceeds.
- **Payment method:** CONFIRMED — simulated online payment only; no live gateway or COD in this phase. PaymentMethod enum includes COD as a future extension, not an enabled option.
- **Money:** CONFIRMED — preserve existing whole-taka integer convention (`priceTk`); order totals and snapshots use whole taka. Blueprint references to paisa are stale and must be reconciled.
- **Inventory:** PROVISIONAL implementation — atomically reserve stock during order creation using conditional decrement inside a Serializable transaction; cancellation releases it. Delayed/abandoned pending-order expiry and recovery need a deliberate follow-up before production.
- **Delivery:** CONFIRMED — DeliveryOption is database-configurable; migration does not seed made-up real-world delivery fees. Checkout is blocked until at least one active option is configured.
- **Order snapshots:** CONFIRMED — delivery details, delivery label/fee, product name/SKU/unit price/quantity/line total are copied into the order.
- **Idempotency:** CONFIRMED design — unique `(userId, checkoutKey)` prevents duplicate order creation; payment attempt has unique idempotency key/reference.
- **Authorization:** CONFIRMED — order read actions scope queries to the current session user; no client-supplied user ID is trusted.
- **Verification:** NOT VERIFIED — generated patch has not been run against the user's current local checkout branch or Supabase.


## Phase 4 hardening decisions — 5 November 2026

| Decision | Status | Notes |
|---|---|---|
| Checkout idempotency | IMPLEMENTED IN PATCH — VERIFY LOCALLY | Keep a browser-tab checkout UUID across retries; store a SHA-256 request fingerprint with the order. Same key + same fingerprint returns the original order; changed details are rejected. |
| Payment request idempotency | IMPLEMENTED IN PATCH — VERIFY LOCALLY | Every simulated payment attempt has a UUID-backed idempotency key. A replay returns the recorded result; a new key after a failed attempt creates a retry attempt. |
| Payment/order transitions | IMPLEMENTED IN PATCH — VERIFY LOCALLY | Use conditional `updateMany` state transitions in Serializable transactions. Retry Prisma P2034 conflicts; order confirmation and payment success commit together. |
| Stock reservation | IMPLEMENTED IN PATCH — VERIFY LOCALLY | Conditional stock decrement occurs inside the order-creation transaction. Cancellation/expiry uses a single conditional order transition; stock is restored in the same transaction exactly once. |
| Pending reservation expiry | IMPLEMENTED IN PATCH — SCHEDULER NOT CONFIGURED | Pending orders expire after 30 minutes. Opportunistic sweeps run during checkout/order reads; a Bearer-secret-protected GET/POST endpoint supports a deployment scheduler. Configure the actual scheduler when hosting is selected. |
| Saved addresses | IMPLEMENTED IN PATCH — VERIFY LOCALLY | Customer may choose one of the five most recently updated addresses. Server resolves the address using both address ID and signed-in user ID; manual entry remains available. |
| Demo delivery option | IMPLEMENTED IN PATCH — VERIFY LOCALLY | Seed creates `DEMO_STANDARD` with zero fee and explicit demo wording. `update: {}` preserves an existing configuration; this is not a real delivery policy. |
| Fulfilment lifecycle | IMPLEMENTED IN PATCH — VERIFY LOCALLY | Add `FulfillmentStatus` separately from order/payment status. COD remains disabled; future COD orders can be confirmed while payment remains pending and fulfilment progresses independently. |
| Historical order items | CONFIRMED | `OrderItem.productId` intentionally has no Product foreign key. Name/SKU/price/quantity snapshots remain readable after product deletion. |
| Database invariants | IMPLEMENTED IN PATCH — VERIFY LOCALLY | Add CHECK constraints for non-negative product prices/stock, delivery fees, order totals and valid order-item quantities/line totals. |
| Money | CONFIRMED | All Phase 4 money remains whole-taka integers (`priceTk`); Blueprint conceptual text is reconciled to this rule. |
| Verification state | NOT VERIFIED | Patch has been prepared against the uploaded source snapshot, not yet applied to the user's local repository. The new migration and runtime/concurrency/browser tests must pass before Phase 4 can close. |


## Handoff update — 8 November 2026

| Decision | Status | Notes |
|---|---|---|
| Sign-in completion | IMPLEMENTED IN HANDOFF — VERIFY LOCALLY | A successful Better Auth sign-in must not be blocked by a guest-cart merge error. The form navigates after authentication; `CartProvider` owns the idempotent merge and retains guest storage until the merge succeeds. A ref guard prevents rapid duplicate form submissions. |
| Sign-out cart reset | IMPLEMENTED IN HANDOFF — VERIFY LOCALLY | A dedicated signed-out event clears the previous account's cart state synchronously, then restores only local guest items. It intentionally avoids an immediate account-cart Server Action read that could observe a stale session cookie. `router.refresh()` refreshes Server Components; `revalidatePath()` is not used to mutate client context state. |
| Saved-address management | IMPLEMENTED IN HANDOFF — VERIFY LOCALLY | Account UI can create and remove up to five saved delivery addresses. Server actions require a session, validate input with the existing delivery schema, and scope deletion to the current user. The five-address limit is checked in a Serializable transaction. Checkout continues to resolve a selected address with both ID and authenticated user ID. |
| Shared site shell | IMPLEMENTED IN HANDOFF — VERIFY LOCALLY | Header/footer are rendered once from the root layout so home, catalogue, product, cart, account and checkout routes share navigation. Duplicate route-level header/footer markup was removed from home, catalogue and cart. |
| Homepage catalogue source | IMPLEMENTED IN HANDOFF — VERIFY LOCALLY | Home featured products and categories now come from active PostgreSQL catalogue data. If no featured products exist, the home page falls back to the four newest active products. |
| Environment template | IMPLEMENTED IN HANDOFF | Added `.env.example` with names and placeholders only. Real `.env.local` remains private and excluded. |

The handoff fixes are source changes only until the user applies them locally and verifies them with their actual dependencies, environment variables and PostgreSQL database.


## Handoff UI accessibility update — 8 November 2026

- **Primary blue token:** updated from `#356DFF` to `#2A5BE0`. The previous blue measured approximately 4.39:1 against white and did not meet WCAG AA's 4.5:1 normal-text threshold. The new token measures approximately 5.72:1 against white and 5.33:1 against the `#F5F7FB` page surface. Contrast still needs page-by-page verification because other foreground/background combinations may differ.
- **Cyan token:** retained for dark surfaces and decorative accents; do not use it for normal text on white/light surfaces.

## Phase 4 completion decisions (9 November 2026)

| Decision | Status | Notes |
| --- | --- | --- |
| Simulated payment gating | CONFIRMED | Off unless `ENABLE_SIMULATED_PAYMENT=true`; server action and payment page both refuse otherwise. Previously any customer could mark their own order paid in production. |
| Expected errors as values | CONFIRMED | Server Actions return `ActionResult`; thrown errors are reserved for unexpected failures. Next.js masks thrown messages in production. |
| Domain logic outside Server Actions | CONFIRMED | `placeOrder` and `settleSimulatedPayment` are plain server modules taking `userId`, so they are testable against a real database. Actions only handle session + validation. |
| Read queries are not Server Actions | CONFIRMED | `getMyOrders`, `getMyOrder`, `getCheckoutData` live in `src/lib` (data-access layer), not in a `"use server"` file. |
| Database CHECK constraints | CONFIRMED | Migration `add_integrity_constraints`; Prisma does not model them. |
| Formatting | CONFIRMED | Prettier (`pnpm format`), LF line endings. |
| Refunds | DEFERRED | Manual until a real gateway exists. |

## Phase 5 decisions (10 November 2026)

| Decision | Status | Notes |
| --- | --- | --- |
| Roles | CONFIRMED | One `UserRole` enum column (`CUSTOMER`/`ADMIN`) instead of the Better Auth admin plugin: we need one role, and the plugin adds impersonation, banning and extra tables we would have to secure. Revisit only if finer permissions are needed. |
| Admin bootstrap | CONFIRMED | Terminal command only (`pnpm admin:promote`); requires an existing verified account. |
| Role source of truth | CONFIRMED | Always re-read from the database; the session cookie never carries authority. |
| Admin authorization layers | CONFIRMED | proxy (UX redirect) → layout/page `requireAdmin` → query `assertAdmin` → action `getAdminUser`. Layout checks alone are not trusted. |
| No hard delete of products | CONFIRMED | Archive instead; order items keep snapshots either way. |
| Stock changes | CONFIRMED | Relative adjustments with a reason, conditional UPDATE, audited. Absolute "set stock" is not offered (it races with orders). |
| Order fulfilment | CONFIRMED | State machine in `order-transitions.ts`; only CONFIRMED orders move; cancel only before shipping; returns not auto-restocked; refunds manual and flagged. |
| COD collection | CONFIRMED | Payment becomes SUCCEEDED when the order is marked delivered. |
| Audit trail | CONFIRMED | `audit_log` table, written in the same transaction as the change; actor email snapshotted. |
| Product page caching | CONFIRMED | Content cached with `cacheTag` + `cacheLife("minutes")`, expired by `updateTag` on admin edits; stock streamed live. |
| 404 status | CONFIRMED (limit) | See STATUS "Known limits". |
| Route groups | CONFIRMED | Storefront in `(store)`, admin has its own layout; URLs unchanged. |
| Admin 2FA | DEFERRED | Recommended before launch (Better Auth two-factor plugin). |

## Phase 6 decisions (12 November 2026)

| Decision | Status | Notes |
| --- | --- | --- |
| Email delivery | CONFIRMED | Transactional outbox + Resend idempotency key + cron retry, instead of sending inline. An email exists iff the order change committed; failures are retried and visible. |
| Email content | CONFIRMED | No promises beyond known business rules (no refund timelines, no delivery estimates). |
| Image storage | CONFIRMED | Supabase Storage (already in the stack) via `@supabase/storage-js` only — not the full supabase-js — public bucket, uploads through the server with the service-role key. Auth stays Better Auth; Supabase Auth/REST/RLS-policies are not used. |
| Image rules | CONFIRMED | JPEG/PNG/WebP by magic bytes, 4 MB, 5 per product, SVG refused. Concurrency handled with a product row lock. |
| RLS | CONFIRMED | Deny-all (no policies) as defence in depth; real access control stays in server code. Supabase Data API should also be switched off. |
| AI provider | CONFIRMED | Anthropic API (`claude-haiku-5-5` by default, configurable). Read-only tools, grounded citations, DB-backed rate and token-budget limits, no chat storage. |
| Animation | CONFIRMED (revised) | Lenis (smooth scroll) + GSAP ScrollTrigger for reveals, CSS for hero entrance and micro-interactions. Smooth scrolling is disabled for reduced-motion and touch; admin and checkout flows are never scroll-jacked beyond the store layout. Initial CSS-only choice reversed after owner feedback. |
| Cron | DEFERRED | One endpoint (`/api/cron/maintenance`); scheduler (Vercel Cron vs Supabase pg_cron + pg_net) chosen at deployment. |
| Abandoned-cart emails | DEFERRED | Needs a consent and privacy decision first. |

## Phase 7 decisions (15 November 2026)

| Decision | Status | Notes |
| --- | --- | --- |
| AI shopping assistant | REMOVED | Owner decision (needs a paid API). Code, table and dependency deleted; may return later, possibly via n8n. |
| Admin 2FA | CONFIRMED | Better Auth `twoFactor` plugin (TOTP + one-time backup codes), mandatory for administrators; `REQUIRE_ADMIN_2FA=false` is a recovery-only escape hatch. Customers may opt in. |
| CSP | CONFIRMED (limit) | `script-src 'self' 'unsafe-inline'`. Strict `script-src 'self'` (with or without SRI) was tested in a real browser and breaks hydration; nonces would make every page dynamic, conflicting with Cache Components. All other directives strict. |
| HSTS / upgrade-insecure-requests | CONFIRMED | Only when `SITE_URL` is a real HTTPS host (never localhost). |
| Order abuse limits | CONFIRMED | 5 orders/hour/account, 3 open online-payment orders; counted inside the Serializable order transaction. |
| Policy pages | CONFIRMED | Static routes (a catch-all dynamic route returned HTTP 200 for unknown URLs). Placeholder wording is deliberately factual; the owner must finalise it. |
| Concurrency style | CONFIRMED | Single conditional UPDATEs and row locks where possible; Serializable only for multi-statement checks (orders, payments). Stock adjustments and image changes no longer use Serializable retries. |
| Monitoring | CONFIRMED | `/api/health` + structured error logs now; Sentry deferred (account and privacy decision). |
| Browser tests | CONFIRMED | Playwright + axe, run against a production build, own users prefixed `e2e-`. |
| Guest checkout | DEFERRED | Recommended for conversion (see REVIEW.md); needs a product decision on phone verification. |

## Integrations decisions (17 November 2026)

| Decision | Status | Notes |
| --- | --- | --- |
| Product deletion | CONFIRMED | Permanent delete only for archived products, behind a warning dialog; audit-logged; order history is snapshot-based so it survives. |
| Payment confirmation | CONFIRMED | Only the gateway's validation API confirms a payment (browser return and IPN share one idempotent routine). Success/fail/cancel URLs never change state by themselves. Money that cannot be applied is flagged for refund, never silently confirmed. |
| Gateway mode | CONFIRMED | Sandbox unless `SSLCOMMERZ_MODE` is exactly `live`; the dashboard warns about sandbox-in-production. |
| COD OTP | CONFIRMED (demo only) | Code derived with HMAC from a server secret; lockout and resend limits. Reuses `PENDING_PAYMENT` (labelled "Awaiting phone confirmation") so expiry and stock release need no new path. A real SMS provider is a prerequisite for real use. |
| Courier | CONFIRMED (demo only) | Provider interface + mock. Real couriers deferred until credentials exist to verify against. |
