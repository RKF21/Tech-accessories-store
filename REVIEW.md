# Security, UX and "premium" review (end of Phase 7)

An honest assessment of where the project stands. "Verified" means exercised by an automated test or a real-browser run in the reviewer's sandbox; it does not mean "safe against everything".

## Security — what is strong

- **Server is the only authority.** Prices, stock, totals and delivery fees are always recomputed in the database transaction; the browser sends only choices. Verified with concurrency tests (the last unit sold once; double-submits create one order).
- **Layered access control.** Redirect proxy → page guard → query guard → action guard, with the role re-read from the database every time. Admins must use two-step verification, verified end-to-end in a browser.
- **Auditability.** Sensitive admin actions are logged in the same transaction as the change.
- **Data-store hardening.** Database CHECK constraints, row level security on every table (a test fails if a new table lacks it), images validated by file signature.
- **Abuse limits.** Sign-in, sign-up, reset and 2FA rate limits; per-account order caps; unpaid-reservation expiry.
- **Hygiene.** Security headers and CSP, `pnpm audit --prod` clean, no secrets in the repository, structured error logging, a health endpoint.

## Security — known residual risks (ranked)

1. **No payment gateway yet.** Only cash on delivery is real. COD invites fake orders; the order caps limit damage but do not stop a determined person. *Recommendation:* confirm orders by phone/SMS OTP before dispatch, and add bKash/Nagad/SSLCOMMERZ when your merchant account is approved.
2. **Bots can trigger emails.** Sign-up and password-reset send emails to any address; rate limits slow this but a CAPTCHA (Cloudflare Turnstile is free) is the proper fix.
3. **CSP allows inline scripts.** Next.js's hydration scripts differ per request, and a nonce would force every page to render dynamically (conflicts with the Cache Components design). A strict `script-src 'self'` was tried and breaks the site. Everything else in the policy is strict. Mitigation: React escapes output; there is only one `dangerouslySetInnerHTML` (JSON-LD, with `<` escaped).
4. **Rate limits are per auth endpoint only.** Cart, address and checkout actions rely on the Server Action origin check and the order caps. Add a shared limiter (e.g. Upstash) if you see abuse.
5. **Sessions last 7 days.** Reasonable for customers; for admins consider a shorter lifetime and an alert email on new admin sign-ins.
6. **Refunds and returns are manual**; paid-online cancellations are flagged but not automated.
7. **No security-event emails** (password changed, 2FA turned off) and no self-service account deletion/data export — worth adding before serving EU/UK customers.
8. **Dependencies:** production audit is clean; development tooling (ESLint's `minimatch`) has advisories that never reach production — update when convenient.

## UX / premium feel — what works

Distinct visual identity, strong hero and product framing, consistent spacing, no layout shift (measured CLS ≈ 0 on every main page), fast first paint in the sandbox (LCP < 1.3 s on a fast machine), accessible by default (no WCAG A/AA violations found on 12 public and 13 signed-in pages at phone, tablet and desktop widths), real 404s, keyboard skip link, reduced-motion respected, smooth scrolling and staggered reveals that switch off for touch and reduced-motion users.

## UX — highest-value next steps for conversion

1. **Guest checkout with a phone number.** Today checkout requires an account; for Bangladeshi COD shoppers that is the biggest drop-off risk.
2. **Real photography** on every product (the system supports five per product; the illustration fallback is a placeholder, not a brand).
3. **Bangla language option** for the storefront and emails.
4. **Order tracking by order number + phone** for guests, and SMS/WhatsApp status messages.
5. **Search suggestions and a "recently viewed"/"you may also need" row** on product pages.
6. **Trust content you can honestly publish:** real delivery times, return window and warranty (edit `src/content/policies.ts`), a contact phone number, and real reviews only once real customers exist — never invented.
7. Measure real users (privacy-friendly analytics) before tuning further; the sandbox numbers are not phone-on-4G numbers.
