# Local setup — NEXORA tech accessories store

This handoff is a source-code snapshot. It does not contain `.env.local`, database credentials, `node_modules`, `.next`, `.git`, or a local database file.

## 1. Requirements

- Node.js compatible with the installed Next.js release (the user's current development machine has Node.js 26.8.2).
- pnpm `12.9.1`.
- PostgreSQL database.
- Windows PowerShell users may need `pnpm.cmd` if PowerShell blocks the `pnpm.ps1` shim.

## 2. Install dependencies

From the project root:

```powershell
pnpm.cmd install --frozen-lockfile
```

## 3. Configure environment

Copy `.env.example` to `.env.local` and replace placeholders locally. Never upload `.env.local` or paste its values into chat.

- `DATABASE_URL`: runtime PostgreSQL connection. Use the provider's pooled/runtime connection where appropriate.
- `DIRECT_URL`: direct PostgreSQL connection used by Prisma Migrate.
- `BETTER_AUTH_SECRET`: generate a new random secret of at least 32 characters.
- `BETTER_AUTH_URL`: local application origin, normally `http://localhost:3000`.
- `NEXT_PUBLIC_AUTH_URL`: Better Auth browser client origin; keep it aligned with `BETTER_AUTH_URL`.
- `SITE_URL`: canonical public site origin; keep localhost locally and use the real HTTPS domain only after deployment.
- `RESEND_API_KEY` and `EMAIL_FROM`: optional during local UI work; needed for real verification/reset email delivery. Use a sender allowed by your Resend account.
- `CRON_SECRET`: a private random value (32+ characters) protecting `GET /api/cron/maintenance`, which expires unpaid reservations and retries order emails.
- `ENABLE_COD` / `ENABLE_SIMULATED_PAYMENT`: payment methods. Keep the simulator `false` on any store that takes real orders.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`: optional product images. Create a public bucket named `product-images` in Supabase → Storage. The service-role key is server-only.

## 4. Database setup

Do not run `migrate reset` against any database containing data.

```powershell
pnpm.cmd prisma validate
pnpm.cmd prisma migrate status
pnpm.cmd prisma migrate deploy
pnpm.cmd prisma generate
pnpm.cmd prisma db seed
pnpm.cmd seed:delivery
```

Check the migration status output before and after deploying. The archive includes the Phase 4 hardening migration; the local database may or may not already have it applied.

## 5. Run locally

```powershell
pnpm.cmd dev
```

Open `http://localhost:3000`.

## 6. Quality checks

```powershell
pnpm.cmd test
pnpm.cmd exec tsc --noEmit
pnpm.cmd lint
pnpm.cmd build
```

If a command fails, stop at the first failure and keep its complete output. Do not share `.env.local`, connection URLs, API keys, `CRON_SECRET`, or real customer data.

## 7. Phase 4 browser checks

Use development accounts and demo products only. Re-test:
- Successful sign-in from a non-empty guest cart.
- Sign-out and immediate cart badge reset.
- Saved-address create/select/delete and cross-user ownership.
- Checkout idempotency, payment success/failure/cancel and stock restoration.
- Order privacy and the protected expiry endpoint.

The simulated payment screen does not charge money. It is not a substitute for a real payment gateway integration.
