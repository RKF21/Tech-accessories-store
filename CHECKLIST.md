# Quality and Release Checklist

Use this as a working checklist, not a claim that the store is already secure or production-ready. Check an item only after testing it. Security, accessibility and automated tests are continuous requirements during development.

## Current verification snapshot (5 November 2026)

User-reported complete: the current five Prisma migrations are up to date; Prisma Client generation, TypeScript check, lint and production build passed on the current local baseline. Phase 3 authentication, verification, recovery, account isolation and guest-cart merge retry flows were user-confirmed. The Phase 4 hardening migration in this patch has not yet been applied. These results do not automatically complete the detailed checks below. Do not mark responsive review, Git secret-tracking, database concurrency, CI, accessibility, performance or production launch items complete without direct evidence.

## A. Foundation

- [ ] Current stable and mutually compatible package versions verified against official docs.
- [ ] Lockfile committed; package manager chosen consistently.
- [x] TypeScript strict mode enabled and `pnpm exec tsc --noEmit` passed.
- [ ] Lint, typecheck, production build and tests run locally.
- [ ] CI runs lint, typecheck, unit tests and build on Linux.
- [ ] `.env*` and local database files are ignored by Git where appropriate; no secrets committed.
- [ ] Environment variables validated on the server; private secrets never use `NEXT_PUBLIC_`.
- [x] PostgreSQL connectivity, migrations and seed data verified (3 categories, 4 demo products).
- [ ] Error, not-found, loading, empty and success states considered for every major route.
- [ ] Working design tokens and typography approved at mobile and desktop sizes.

## B. UI/UX and responsive behavior

- [ ] Test at approximately 360px, 393px, 412px, 768px, 1024px, 1280px and 1440px widths.
- [ ] No horizontal overflow or clipped essential actions.
- [ ] Navigation, filters, product variants, cart drawer and checkout work with touch and keyboard.
- [ ] Product photography has consistent aspect ratios and appropriate crops.
- [ ] Loading skeletons reflect the content they replace; no unnecessary full-screen loader.
- [ ] Empty cart, no results, unavailable product, low stock and failed checkout states are designed.
- [ ] Motion is purposeful and respects `prefers-reduced-motion`.
- [ ] Visible focus indicators, readable type and sufficient text/control contrast.
- [ ] Buttons and links have clear labels; images have appropriate alt text.
- [ ] Form fields have labels, understandable validation errors and announced status changes.

## C. Catalog, URL behavior and SEO

- [ ] Product/category slugs are unique and invalid slugs show a not-found state.
- [ ] Search, sort and filters validate input and are represented in the URL where appropriate.
- [ ] Refresh/back/forward navigation preserves URL-driven filter state.
- [ ] Product price, availability, variants and compatibility come from real catalogue data.
- [ ] Each important page has a meaningful title and description.
- [ ] Canonical URL strategy avoids indexing endless filter/sort combinations.
- [ ] Sitemap and robots output are checked after deployment.
- [ ] Product/Offer/Breadcrumb structured data validates and matches the rendered/database data.
- [ ] No fake reviews, ratings, discount claims or unsupported product specifications.
- [ ] Social sharing metadata/image works on representative URLs.

## D. Authentication and authorization

- [x] Sign-up, sign-in, sign-out, verification and password reset flows were user-confirmed end-to-end in Phase 3. Production sender-domain, HTTPS cookie and shared rate-limit reviews remain separate release gates.
- [ ] Session cookies use secure settings appropriate for the deployment.
- [ ] Unauthenticated users cannot read private account/order/address data.
- [ ] User A cannot read/update User B's order, cart, address or account information.
- [ ] Admin permissions are checked on the server for every admin query and mutation.
- [ ] Proxy-level redirects are treated as a convenience/early check, not the only authorization layer.
- [ ] Login/reset endpoints have reasonable rate limits and safe error messages.

## E. Cart, money and inventory

### Phase 2 implementation tracking (user-reported verification)
- [x] Initial `/cart` UI and guest cart provider added to the project archive.
- [x] Browser persistence stores product IDs and quantities, not prices.
- [x] Server Actions re-read active product prices and stock for cart snapshots/add operations.
- [x] Add-to-cart controls added to database-backed product cards and product details.
- [ ] Local dependency install, typecheck, lint and production build pass after these changes.
- [x] User reported add/update/remove, refresh persistence, and stale/out-of-stock reconciliation checks passing.
- [ ] Keyboard/focus and responsive cart layout reviewed manually.


- [ ] Browser-provided prices/totals are ignored; server reads authoritative prices.
- [ ] Money values use whole-taka integer storage (`priceTk`, e.g. `3490` = ৳3,490) and a centralized BDT formatter/calculator.
- [ ] Quantity, variant, availability, discounts and delivery fee are validated on the server.
- [ ] Guest cart persistence and account-specific cart behavior were user-reported as working; duplicate/concurrent merge idempotency still needs a focused test.
- [ ] Repeated/concurrent guest-cart merge requests do not add duplicate quantities unexpectedly.
- [ ] Concurrent purchases cannot oversell the last item; stock updates use a suitable transaction/atomic update.
- [ ] Order items store a purchase-time snapshot of title/variant/price/quantity.
- [ ] A price change before checkout is shown to the customer before confirming payment.

## F. Checkout, payments and orders

- [ ] Sandbox or simulated payment is used during development; live credentials are not in development logs or source control.
- [ ] Merchant onboarding and production provider eligibility verified before live integration.
- [ ] Payment callback/return URL alone cannot mark an order paid.
- [ ] Provider notification/transaction is verified with the official server-side validation process.
- [ ] Payment notification handler verifies amount, currency, order/reference and allowed status transitions.
- [ ] Duplicate notifications are idempotent and cannot duplicate order fulfilment/email/stock changes.
- [ ] Test successful, failed, cancelled, delayed, malformed, forged and duplicate payment notifications.
- [ ] Failure/timeout/retry paths do not leave inconsistent order, payment and inventory state.
- [ ] Raw card numbers/CVVs are never stored by this application.
- [ ] Email/order notifications are retried safely and do not determine payment truth.
- [ ] Order status changes are controlled and auditable.
- [ ] COD (if enabled) has separate and explicit payment/fulfilment states.

## G. Admin and operations

- [ ] Only authorized admins can create/edit/delete/unpublish products.
- [ ] Stock and order status changes validate allowed transitions.
- [ ] Sensitive admin changes have an audit record where appropriate.
- [ ] Image/media uploads (if supported) validate type, size and storage permissions.
- [ ] Empty, loading, permission-denied and error states exist for admin screens.

## H. AI assistant (only when Phase 6 begins)

- [ ] Answers are grounded in current published catalogue results.
- [ ] It clearly says when it cannot find a product or reliable detail.
- [ ] It cannot alter carts, prices, stock, payments, user accounts or orders.
- [ ] User prompts and product descriptions are treated as untrusted input.
- [ ] Rate, token and spend limits are enforced server-side.
- [ ] Provider API keys are server-only; no secret is exposed to the browser.
- [ ] Errors, timeouts, prompt-injection attempts and unavailable AI provider states are tested.
- [ ] Privacy disclosure and retention rules are considered before saving chat history.

## I. Accessibility and performance

- [ ] Automated accessibility checks run on important routes.
- [ ] Manual keyboard-only review completed for menus, filters, dialogs and checkout.
- [ ] Screen-reader smoke test completed for major purchase flows.
- [ ] Reduced-motion mode checked.
- [ ] Lighthouse/PageSpeed checks run on home, category, product and checkout routes.
- [ ] Images have appropriate sizes/dimensions and avoid preventable layout shifts.
- [ ] Client JavaScript and third-party scripts are kept to a justified minimum.
- [ ] Core Web Vitals targets reviewed: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 at the 75th percentile where measurement data exists.

## J. Production launch gate

- [ ] Real merchant/provider approval, payment credentials and callback URLs tested in the production-like environment.
- [ ] Delivery zones/fees, return/refund, warranty, privacy, terms and contact details reflect actual business policies.
- [ ] Relevant tax/legal/accounting requirements reviewed by an appropriate professional.
- [ ] Hosting/provider commercial terms, database region and recurring costs verified.
- [ ] Database backups enabled and a restoration exercise completed.
- [ ] Monitoring and alerting cover application errors and payment/order failures.
- [ ] Secrets management, security headers and tested Content Security Policy configured.
- [ ] Dependency and framework security advisories reviewed; supported security patches installed.
- [ ] End-to-end test of browse → cart → checkout → verified payment → order history passes.
- [ ] Rollback/deployment recovery plan documented.
- [ ] Final unresolved risks and limitations documented; do not call the site production-ready while critical items remain unchecked.


### Phase 3 verification (user-confirmed)
- [x] Apply Prisma migration and regenerate Prisma Client.
- [x] TypeScript, ESLint and production build pass.
- [x] Registration, email verification, sign-in and sign-out flow.
- [x] Password reset; invalid/expired token handling and old-password rejection.
- [x] Retry same guest-cart merge key without duplicate quantity changes.
- [x] Guest-cart merge and account cart isolation checks.

### Phase 4 hardening patch checklist (not yet applied/verified)
- [ ] Apply `20261105010000_harden_checkout_lifecycle` migration and regenerate Prisma Client.
- [ ] Run `pnpm.cmd test`, TypeScript, ESLint and production build.
- [ ] Confirm checkout re-reads database prices and stock; browser totals are ignored.
- [ ] Verify same checkout key + same request fingerprint returns the same order.
- [ ] Verify same checkout key + changed details is rejected.
- [ ] Verify checkout key survives a refresh/retry in the same browser tab.
- [ ] Verify saved-address selection loads only an address owned by the signed-in user.
- [ ] Verify delivery seed creates the labelled demo option and preserves an existing option configuration.
- [ ] Verify concurrent checkouts cannot reserve more than available stock; exercise P2034 retry behavior.
- [ ] Verify payment success is only recorded by the server simulation action, not by a URL.
- [ ] Verify duplicate payment request keys replay the same result; a new key can retry a failed payment.
- [ ] Verify success and cancellation races produce one terminal order state.
- [ ] Verify cancellation and expiry release stock exactly once.
- [ ] Verify expired pending reservations are processed by the protected cron route and scheduled in the deployment platform.
- [ ] Verify user A cannot read or mutate user B's order/payment.
- [ ] Verify order snapshots remain unchanged after product edits or deletion.
- [ ] Verify database check constraints reject negative stock/prices/fees and inconsistent totals.
- [ ] Run browser keyboard/mobile checks for saved addresses and checkout error states.


## Handoff update — 8 November 2026 (source changes prepared; local checks pending)

- [x] Source change prepared: sign-in navigates after successful authentication even if cart merge temporarily fails.
- [x] Source change prepared: cart provider owns guest-cart merge and does not clear guest storage until server confirmation.
- [x] Source change prepared: a successful sign-out clears the signed-in cart count immediately and restores only locally stored guest items.
- [x] Source change prepared: account UI can create/remove saved addresses; server validates fields and scopes mutations to the authenticated user.
- [x] Source change prepared: home page reads featured/latest products and categories from PostgreSQL.
- [x] Source change prepared: shared header/footer are rendered once from the root layout.
- [ ] Locally run `pnpm.cmd test`, `pnpm.cmd exec tsc --noEmit`, `pnpm.cmd lint` and `pnpm.cmd build` after applying this handoff.
- [ ] Browser verify sign-in with a non-empty guest cart and confirm one successful click navigates.
- [ ] Browser verify sign-out immediately changes the header cart count without a manual page refresh.
- [ ] Create a saved address as User A; confirm it appears in checkout and pre-fills delivery details.
- [ ] Confirm User B cannot delete or use User A's saved address ID.
- [ ] Re-run Phase 4 Step 5 tests 3, 5 and 7, which were previously pending or blocked.


## Handoff colour contrast update — 8 November 2026
- [x] Primary blue token changed to `#2A5BE0` (approximately 5.72:1 against white and 5.33:1 against the page surface `#F5F7FB`).
- [ ] Verify all actual text/button/focus combinations with a contrast checker and manual UI review. Cyan is decorative or dark-surface-only until a specific pairing is checked.

## Phase 7 update — 15 November 2026

Most boxes above are intentionally left unticked: tick them only after you have seen the result yourself. Evidence from the reviewer sandbox is recorded in `STATUS.md` (Phase 7 → Evidence). Your own tests are in `SECURITY-CHECKLIST.md`; deployment and recovery steps are in `DEPLOYMENT.md`; the security/UX assessment is in `REVIEW.md`.

- [ ] Replace placeholder policy text in `src/content/policies.ts`, then set `POLICIES_REVIEWED = true`.
- [ ] Production variables set (`DEPLOYMENT.md` §2); `ENABLE_SIMULATED_PAYMENT` is off.
- [ ] A backup → restore rehearsal completed on the real project.
- [ ] Uptime monitor on `/api/health`.
