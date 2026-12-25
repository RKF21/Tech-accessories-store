# Project Status

**Last updated:** 9 November 2026
**Working name:** NEXORA (final brand name/logo still undecided)
**Current phase:** Phase 7 (release readiness) complete in code — awaiting the owner's tests and the non-code launch tasks below. There is no Phase 8; remaining work is launch preparation and the owner's polish list.

## Stack (verified from `package.json`)

Next.js 16.4.2 · React 19.3.0 · TypeScript strict · Tailwind CSS v4 · Prisma 7.10.1 + PostgreSQL (Supabase) · Better Auth 1.7.14 · Resend · pnpm 12.9.1.
Money is stored as **whole-taka integers** (`priceTk: 3490` = ৳3,490), not paisa.

## Phase record

| Phase | Status | Evidence |
| --- | --- | --- |
| 0 Foundation | Done | Owner-verified. |
| 1 Catalogue & SEO | Done | Owner-verified. Invalid product slugs show the not-found page with `noindex`; the HTTP status is 200 by Next.js 16 design (streaming starts with 200; see "Known limits"). |
| 2 Guest cart | Done | Owner-verified. |
| 3 Accounts | Done | Owner-verified (sign-in/out, verification email, cart isolation). |
| 4 Checkout & orders | Done | Owner-verified (9 November 2026). |
| 5 Admin | Done | Owner-verified (11 November 2026). |
| 6 Differentiators | Done | Owner-verified (13 November 2026). The AI assistant was later removed at the owner's request. |
| 7 Release readiness | Done in code | See below. Owner tests pending. |

## Demo-ready integrations (added after Phase 7)

- **Delete product:** archived products only, behind a warning dialog (past orders, carts, images, stock) and audit-logged; past orders keep their own copy of name, price and quantity.
- **SSLCOMMERZ online payment (sandbox or live):** shown at checkout when `SSLCOMMERZ_STORE_ID/PASSWORD` are set. The order is held 30 minutes; the customer pays on the SSLCOMMERZ page; the browser return AND the server notification (IPN) are both **verified with the gateway's validation API** (transaction id, amount in paisa, currency) before the order is confirmed. Posted bodies and success URLs are never trusted; repeated or simultaneous notifications confirm once. A payment that arrives late, twice or for the wrong amount never confirms an order: it is recorded in the order's history and shown as "Payment needs attention" for a manual refund. Fail and cancel pages change nothing.
- **Courier booking (demo):** one booking per order (database rule) while the order is being processed; tracking code shown to the customer and in the shipping email; an order with a booked courier cannot be cancelled until the booking is cancelled. Only the demo provider exists; a real one (for example Pathao) plugs into `src/lib/courier.ts`.
- **COD phone confirmation (demo):** with `COD_REQUIRE_OTP=true` a COD order is held until a 6-digit code is entered (5 wrong tries lock it, 3 sends, 30 s between sends, held stock released on expiry). The code is derived from a server secret and never stored. `SMS_PROVIDER=demo` shows it on screen; **no real SMS provider is integrated**, so it proves nothing about the phone yet.

Evidence (reviewer sandbox): 70 unit and 90 database tests; mutation checks on the payment validation, amount check, OTP lockout, courier cancel guard and delete rules each made a test fail; real-browser tests of the full gateway journey against a **fake** SSLCOMMERZ (pay, fail, cancel, retry, double notification, forged return and notification), the OTP flows, courier booking, purchase journey, admin two-step verification and product deletion. **Not verified:** the real SSLCOMMERZ sandbox (the reviewer environment cannot reach it). Field names and endpoints follow SSLCOMMERZ's published v4 API, but the first run with your sandbox keys is the real test. Also not verified: bKash/Nagad inside the gateway, real SMS, real couriers, and the accessibility suite after these last changes.

## Phase 7 — what exists

- **Admin two-step verification (TOTP + backup codes)** via Better Auth's `twoFactor` plugin: required for administrators (`REQUIRE_ADMIN_2FA`), enrolment and sign-in challenge UI, brute-force lock built into the plugin plus our rate limits. An admin without 2FA is sent to Account security and cannot use any admin page, query or action.
- **Security headers and CSP** (`src/lib/security-headers.ts`): strict except `script-src 'unsafe-inline'` (reason in REVIEW.md); HSTS and upgrade-insecure-requests only on a real HTTPS site; framing, plugins, foreign bases, form targets and connections locked down.
- **Abuse limits:** max 5 orders per account per hour and 3 open online-payment orders; checked inside the order transaction.
- **Policy pages:** `/shipping`, `/returns`, `/privacy`, `/terms`, `/contact` as real static routes (and in the sitemap). Text states only what is true of the app and says plainly what the owner has not published; the dashboard warns until `POLICIES_REVIEWED` is set.
- **Operations:** `/api/health`, structured error logging (`src/instrumentation.ts`), `vercel.json`, `DEPLOYMENT.md` (env table, first deploy, cron, backups, rollback, locked-out admin), `SECURITY-CHECKLIST.md`, `REVIEW.md`.
- **Browser test suite** (Playwright + axe, `pnpm test:e2e`) and a CI job: accessibility/responsive/headers on every page, the full guest → sign-in → cash-on-delivery → admin fulfilment → customer journey, and the 2FA flows.
- **Fixes found by real-browser testing:** `a { color: inherit }` was overriding Tailwind colours on links (moved to the base layer); scrollable admin tables were not keyboard-focusable; layout shift on home and cart (CLS 0.11–0.13 → ≈ 0); a catch-all route that returned HTTP 200 for unknown URLs (now real 404s).
- **Removed:** the AI shopping assistant (code, table, dependency), by owner decision.

## Evidence (what was actually executed)

Reviewer sandbox: PostgreSQL 16, Node 22, **a real headless Chromium 153** driven by Playwright — not the owner's Windows/pnpm/Supabase setup.

- `tsc`, `eslint`, `prettier --check` clean. 57 unit tests, 64 database integration tests pass.
- Browser: 42 accessibility/responsive/header tests, 3 purchase-journey tests, 1 admin 2FA journey — pass. A separate sweep of 60 signed-in page × viewport combinations (account, checkout, security, nine admin pages) found zero WCAG A/AA/2.2 violations, zero horizontal overflow, zero console errors.
- Measured in the browser: CLS 0.000–0.004; LCP 168–756 ms (fast sandbox CPU, localhost); 762–948 KB of **uncompressed** transfer per page.
- Backup → restore exercised with `pg_dump`/`pg_restore` (rows, RLS and CHECK constraints intact); all migrations apply from an empty database to 18 tables with RLS on.
- `pnpm audit --prod`: no known vulnerabilities. (`pnpm audit` including dev tools: 3 advisories in ESLint's `minimatch`, development only.)

**Not verified:** Resend delivery, Supabase Storage uploads, your Vercel/Supabase configuration, Windows, Firefox/Safari rendering, real phones and networks, and the RLS migration against your Supabase `postgres` role.

## Launch tasks that are not code

Brand name and logo · real product data and photos · real policy text and `POLICIES_REVIEWED = true` · domain and HTTPS · Resend domain verification · production Supabase project (Data API off, bucket, backups confirmed) · payment gateway merchant approval (SSLCOMMERZ or other) if online payment is wanted · Bangladesh legal/tax advice · an uptime monitor · a fake-order policy (OTP or confirmation call) · your own polish list.

## Phase 6 — what exists

- **Order emails (transactional outbox):** confirmation, shipped, delivered and cancelled emails are queued in the same transaction as the order change (`email_outbox`, unique per order+kind), then sent after the response and retried by `/api/cron/maintenance` with back-off (2/4/8/16 min, 5 attempts). Resend's idempotency key prevents a crash-retry from double-sending. Failures are visible in Admin → Emails with a Retry button; the dashboard shows the failed count. Templates escape all customer text.
- **Product photos:** up to 5 per product in a public Supabase Storage bucket, uploaded server-side (service-role key never reaches the browser). Type is verified from the file's first bytes (JPEG/PNG/WebP only; SVG refused), 4 MB cap, per-product row lock keeps limits and positions exact, a failed save removes the uploaded file. Storefront shows the primary image on cards, a gallery on the product page, and `image` in JSON-LD/Open Graph. Products without photos keep the generated illustration.
- **AI shopping assistant ("Ask NEXORA"):** read-only. Tools only search published products. Replies cite products as `[[slug]]`; only slugs a tool actually returned become cards, anything else is stripped. Tool results travel as data, never in the system prompt. Limits (stored in PostgreSQL, so they hold across servers): 6/min and 40/day per anonymous visitor (100/day signed in), plus a global daily token budget. Identities are salted hashes. Same-origin check, body-size cap, input validation. Chats are not stored. Off unless `ANTHROPIC_API_KEY` is set.
- **Database hardening:** row level security enabled (no policies) on every table, with `anon`/`authenticated` grants revoked on Supabase, so the Data API exposes nothing even if switched on. The Prisma connection (table owner) is unaffected. A test fails if any future table lacks RLS.
- **Motion (revised after owner feedback, 13 November):** Lenis smooth scrolling on storefront pages (off for reduced-motion and touch devices) driven by GSAP's ticker; GSAP ScrollTrigger staggered reveals for below-the-fold grids (`RevealGroup`; content is visible without JavaScript and nothing already on screen is hidden); CSS hero entrance and floating hero object; card hover zoom, gallery fade, add-to-cart "Added ✓" and cart-badge pop. All respect `prefers-reduced-motion`. The first Phase 6 cut used CSS scroll-driven animations only, which do not run in Firefox and gave no smooth scrolling — that fell short of the brief.
- **Admin clarity:** explicit "Edit" button on every product row, "Edit this product" link on the storefront for signed-in admins, and an Integrations panel on the dashboard showing which optional services (email, images, assistant, cron, simulator) are configured, without revealing any values.

## Phase 5 — what exists

- **Roles:** `User.role` (`CUSTOMER`/`ADMIN`). The database is the source of truth: `findAdminById` re-reads the role on every admin request and requires a verified email, so a demoted admin loses access immediately. The first admin is created from a terminal: `pnpm admin:promote <email>` (audited, idempotent). No web UI can grant admin.
- **Access control in layers:** `proxy.ts` redirects signed-out visitors with a real 307 (cookie-presence check only); the admin layout and every page call `requireAdmin`; every admin query calls `assertAdmin`; every admin Server Action calls `getAdminUser`. Non-admins get a not-found page.
- **Products:** create / edit / draft / archive (no hard delete, so order history stays intact). Slug and SKU uniqueness give field-level errors. Storefront product content is cached and expired by tag (`updateTag`) on every admin edit; live stock is read separately so it is never stale.
- **Inventory:** relative stock adjustments (`+10`, `-2`) with a mandatory reason, applied with a conditional UPDATE so they are safe while customers are buying. Stock is not editable on the product form on purpose.
- **Orders:** list/search/filter, detail, and a fulfilment state machine (`order-transitions.ts`). Only `CONFIRMED` orders move. Cancel works until shipping, restocks exactly once and needs a reason. Delivering a COD order records the cash as collected. Paid-online cancellations are flagged `refundRequired` (refunds remain manual). Returns are not auto-restocked.
- **Audit log:** every product, stock, order and promotion change writes an `audit_log` row in the same transaction as the change.
- **Layout:** storefront routes moved into the `(store)` route group so the admin area has its own shell (URLs unchanged).

## Evidence (what was actually executed)

Reviewer sandbox: PostgreSQL 16, Node 22, `npm` — not the owner's Windows/pnpm setup.

- `tsc --noEmit`, `eslint .`, `prettier --check .` — clean.
- 52 unit tests and 66 database integration tests — pass. New in Phase 6: the email outbox (once-only delivery, two workers at once, back-off, give-up after 5, HTML/header injection), assistant grounding (invented products stripped, draft/archived products invisible, no exact stock exposed), rate/spend limits (burst, daily, global budget, pruning), image rules (signature check, size, limit under 8 simultaneous uploads, orphan cleanup, positions), and "every table has RLS".
- Mutation checks: breaking the email claim, the published-only filter, the token budget and HTML escaping each made a test fail. A flaky test (1 in 6 runs) exposed that concurrent image uploads could exhaust Serializable retries; replaced with a product row lock, then 15/15 clean runs.
- RLS verified in PostgreSQL: the owner role still reads rows; a role with SELECT but no policy sees zero rows.

**Not verified (motion):** the animations and smooth scrolling were checked only to the extent that the code builds, the CSS/JS ships, and server-rendered content is visible without JavaScript. No browser was available to watch them run.

**Not verified:** Resend delivery, Supabase Storage (uploads, public URLs, `next/image` against it), a real Anthropic call and its answer quality, anything in a real browser (assistant dialog, gallery, animations, admin image UI), Windows, Supabase's RLS behaviour with your `postgres` role (migration `enable_row_level_security`).

## Known limits

- Invalid product slug / non-admin `/admin`: HTTP 200 with a not-found page and `noindex`. Next.js 16 streaming fixes the status at 200 once streaming starts; the official workaround is a database lookup in `proxy.ts`, which the docs advise against. Revisit only if the SEO tool you use reports soft-404s.
- Guest checkout is not offered (an account is required to order).
- No categories editor (three seeded categories). No variants. Cart lines have no thumbnails.
- No real payment gateway; refunds are manual. Emails only reach real customers once a sending domain is verified in Resend.
- The assistant is an LLM: it can still phrase things badly. It is grounded (only tool-returned products can be cited) but its prose is not verified. Responses are not streamed.
- Without a client IP header (plain `localhost`), all anonymous assistant users share one bucket; behind a proxy that sets `x-forwarded-for` this is per visitor.
- Admin accounts have no 2-factor authentication yet (recommended before launch).
- `mergeGuestCart` is not idempotent across retries (low risk).
- Brand name, hosting, domain, return/warranty/delivery policies undecided.
