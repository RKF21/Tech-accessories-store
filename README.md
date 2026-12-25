# NEXORA — Tech Accessories Store

A Bangladesh-first, premium-futuristic e-commerce portfolio project for tech accessories. The current implementation includes a database-backed catalogue, guest/customer carts, Better Auth accounts, saved delivery addresses, checkout, simulated payment, and customer order history.

> **Development demo only:** payments are simulated. No real payment gateway, card collection, or real charge is implemented. Product catalogue and delivery configuration are seed/demo data.

## Requirements

- Node.js 26.8.2 is the current local development runtime for this repository. Use a supported Node.js release compatible with the selected Next.js version when deploying.
- pnpm 12.9.1
- PostgreSQL (the current project was configured for Supabase PostgreSQL)

## Local setup

1. Install dependencies:

   ```powershell
   pnpm.cmd install --frozen-lockfile
   ```

2. Copy `.env.example` to `.env.local` and set your private values. Never commit or upload `.env.local`.

3. Validate and apply existing migrations to your development database, then generate the Prisma Client:

   ```powershell
   pnpm.cmd prisma validate
   pnpm.cmd prisma migrate status
   pnpm.cmd prisma migrate deploy
   pnpm.cmd prisma generate
   pnpm.cmd prisma db seed
   ```

4. Start the development server:

   ```powershell
   pnpm.cmd dev
   ```

Open `http://localhost:3000`. For complete environment-variable explanations and safe verification commands, see [SETUP.md](./SETUP.md).

## Create your first administrator

There is deliberately no sign-up form for admins. Create a normal account, verify its email, then run:

```powershell
pnpm.cmd admin:promote you@example.com
```

Sign in and open `/admin` (an "Admin dashboard" button also appears on your account page).

## Optional services

| Feature | Variables | Without it |
| --- | --- | --- |
| Order emails | `RESEND_API_KEY`, `EMAIL_FROM` | Emails queue, fail visibly under Admin → Emails, and can be retried. |
| Product images | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, public bucket `product-images` | Products show a generated illustration. |

Order emails and the cleanup of expired reservations are retried by `GET /api/cron/maintenance` (send `Authorization: Bearer <CRON_SECRET>` every ~5 minutes from your scheduler).

## Quality checks

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd format:check
pnpm.cmd test          # unit tests, no database needed
pnpm.cmd build
```

Browser tests (accessibility, the purchase journey, admin two-step verification) run against a production build. Install the browser once with `pnpm.cmd exec playwright install chromium`, then:

```powershell
pnpm.cmd build
pnpm.cmd test:e2e
```

They create users prefixed `e2e-` in your database and remove them afterwards; use a development database. If your `.env` has a real `https://` `SITE_URL`, a local production build adds HSTS and `upgrade-insecure-requests`, which breaks plain-HTTP testing: put `SITE_URL="http://localhost:3000"` in a `.env.local` file (it overrides `.env` and is never deployed) before `pnpm.cmd build`.

Database integration tests create and remove their own rows (all prefixed `itest_`). Run them against a development database only:

```powershell
set RUN_DB_TESTS=1
pnpm.cmd test:db
```

## Project documents

- [BLUEPRINT.md](./BLUEPRINT.md) — product plan, architecture, features and phases.
- [DECISIONS.md](./DECISIONS.md) — technical decisions and security rules.
- [STATUS.md](./STATUS.md) — implemented work, test evidence and open items.
- [CHECKLIST.md](./CHECKLIST.md) — release and quality verification.

## Current scope boundary

Phases 0–7 are implemented (storefront, cart, accounts, checkout with cash on delivery, admin area with two-step verification, order emails, product photos, policy pages, security headers, browser test suite). A real payment gateway and the launch tasks in `STATUS.md` remain. Read `DEPLOYMENT.md` before going live and work through `SECURITY-CHECKLIST.md`. Do not describe the app as production-ready until local, database, browser, and deployment checks have passed.
