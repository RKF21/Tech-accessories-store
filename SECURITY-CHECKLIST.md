# Security checklist — things you must test yourself

Automated tests (unit, database, browser) cover the code paths; they cannot test your real accounts, domain, email, hosting or the people using the site. Work through this list on the **deployed** site (and locally where noted). Tick a line only after you have seen the expected result.

## A. As a customer

- [ ] Sign up with an invalid email (`abc`, `a@b`) → rejected. With a short password → rejected.
- [ ] Sign up, then try to sign in **before** verifying the email → refused with a "verify your email" message.
- [ ] Verification email arrives, the link works once, and an old/expired link does not.
- [ ] Wrong password 11 times within a minute → "Too many attempts" (the limit is 10 sign-ins/minute).
- [ ] Forgot password → email arrives → the reset link works once and expires.
- [ ] Sign out, press the browser Back button → account pages do not reappear.
- [ ] Two accounts on one computer: sign out of A, sign in as B → B never sees A's cart, orders or addresses.
- [ ] Copy one of your order URLs (`/account/orders/…`), sign in as a different customer, paste it → "not found".
- [ ] In DevTools → Application → Local Storage, edit the guest cart (quantity 999, a made-up price) → checkout still uses real prices and limits.
- [ ] Two accounts try to buy the last unit at the same moment → exactly one succeeds, the other gets a clear message.
- [ ] Place 5 orders quickly with one account → the 6th is refused ("several orders recently").
- [ ] Try `…/sign-in?next=https://evil.example` → after signing in you stay on this site.
- [ ] Put `<script>alert(1)</script>` in your name and address → it is shown as plain text, and the order email shows it as text too.

## B. As an administrator

- [ ] Your admin account has two-step verification on; signing in asks for a code; backup codes are saved in a password manager (not on the same phone).
- [ ] A **new** admin cannot open `/admin` until they enable 2FA (they are sent to Account security).
- [ ] A normal customer opening `/admin` sees "Page not found" and no admin text.
- [ ] Demote a test admin (`update "user" set role='CUSTOMER' …`) → their open admin tab stops working on the next click.
- [ ] Every admin change (product edit, stock change, order status, image upload) appears in **Admin → Audit log** with your email.
- [ ] Upload a `.svg`, a `.gif` and a `.txt` renamed to `.jpg` as a product image → all refused.
- [ ] Cancel a **paid online** test order → the warning "refund must be arranged manually" appears (refunds are not automatic).
- [ ] Sign out of the admin on any shared or borrowed computer; never share the admin account.
- [ ] The Integrations panel on the dashboard shows no red/amber "Check" item before launch.

## B2. Online payment (when SSLCOMMERZ is on)

- [ ] Pay an order with a sandbox test card: it becomes **Confirmed** and the success page says so.
- [ ] Fail or cancel on the payment page: you return to the store with a clear message, the order stays unpaid, and you can try again.
- [ ] Close the browser right after paying: the order still becomes Confirmed shortly (needs the public IPN URL; test on the deployed site).
- [ ] In production `SSLCOMMERZ_MODE=live` is set only after approval, and the dashboard shows no "sandbox mode" warning.
- [ ] Any order showing **"Payment needs attention"** is checked in the SSLCOMMERZ panel and refunded if money was taken.

## C. Probing the site like an attacker (simple, safe checks)

- [ ] After deploying, scan the domain at securityheaders.com and ssllabs.com → no red grades. (The policy keeps `'unsafe-inline'` for scripts; see REVIEW.md for why.)
- [ ] `https://your-domain/api/cron/maintenance` in a browser → 401. `https://your-domain/api/health` → only `{"status":"ok"}`.
- [ ] Search for `' OR 1=1 --` and `<img src=x onerror=alert(1)>` → harmless "no results".
- [ ] `https://your-domain/admin` while signed out → redirected to sign-in, not an error page with details.
- [ ] A made-up URL returns a real 404 page.
- [ ] Try to call the site from another origin (a local HTML file with a `fetch` POST to `/api/auth/sign-in/email`) → blocked by the origin check.

## D. Deployment and accounts

- [ ] `git log -p | grep -i -E "secret|apikey|password"` finds no real secret; `.env` is not in the repository.
- [ ] Production uses **different** secrets and a **different** database from development.
- [ ] Supabase Data API is off; running `select tablename, rowsecurity from pg_tables where schemaname='public'` shows `true` for every table.
- [ ] The storage bucket `product-images` is the only public bucket; the service-role key exists only in the hosting dashboard.
- [ ] `ENABLE_SIMULATED_PAYMENT` is unset/`false` in production.
- [ ] Resend domain is verified (SPF and DKIM "Verified"); a test order email lands in the inbox, not spam.
- [ ] `pnpm audit --prod` reports no known vulnerabilities (re-run before each release).
- [ ] You have done one **backup → restore into a new database** rehearsal (see DEPLOYMENT.md §6).
- [ ] Uptime monitor is pointed at `/api/health` and alerts your phone/email.
- [ ] Two-factor is on for **every** account that can log into Vercel, Supabase, Resend and your domain registrar, and the registrar account has a unique password.

## E. What was and was not verified for you

Verified by automated tests in a reviewer sandbox (not on your accounts): order/stock/payment state rules under concurrency, role and 2FA enforcement, audit logging, image validation, email queueing and de-duplication, security headers, accessibility (WCAG A/AA/2.2) and mobile layout on every page, the full purchase → admin fulfilment journey, and a backup → restore round trip.

**Not verified and still your responsibility:** real email delivery, real image storage, your hosting configuration, the payment gateway (none is integrated), real customers' behaviour, Bangladeshi legal/tax requirements, and the wording of your policies.
