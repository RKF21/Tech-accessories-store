# Deployment, operations and recovery

This is the runbook for taking NEXORA from your laptop to a real, monitored site. Nothing here has been run against your real Vercel/Supabase accounts — follow it step by step and treat every "check" line as a test you must pass.

## 1. Accounts you need

| Need | Suggested | Notes |
| --- | --- | --- |
| Hosting | Vercel | `vercel.json` pins the functions region to `icn1` (Seoul) to sit next to a Supabase database in `ap-northeast-2`. If your database is elsewhere, change the region to the closest one. |
| Database | Supabase (you already have one) | Use a **separate production project**, not your development database. |
| Email | Resend + a domain you own | Without a verified domain Resend only delivers to your own address. |
| Domain | Any registrar | Needed for HTTPS, email and the payment gateway. |
| Uptime monitor | UptimeRobot / Better Stack (free tiers) | Point it at `/api/health` (expects `{"status":"ok"}`). |
| Error tracking (optional) | Sentry | Not included: it needs an account and a privacy decision. Unhandled server errors are already logged as JSON lines (see `src/instrumentation.ts`). |

## 2. Environment variables (production)

Set these in the hosting dashboard, never in Git. `.env.example` lists every variable.

| Variable | Required | Value |
| --- | --- | --- |
| `DATABASE_URL` | yes | Supabase **transaction pooler** URL (port 6543) of the production project. |
| `DIRECT_URL` | yes | Supabase session/direct URL (port 5432), used only for migrations. |
| `BETTER_AUTH_SECRET` | yes | New random 32+ character value (not the development one). |
| `BETTER_AUTH_URL`, `NEXT_PUBLIC_AUTH_URL`, `SITE_URL` | yes | `https://your-domain` (all three identical). |
| `CRON_SECRET` | yes | New random 32+ character value. |
| `RESEND_API_KEY`, `EMAIL_FROM` | for emails | `EMAIL_FROM` must use your verified domain. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | for photos | Server-only secret; create a **public** bucket. |
| `ENABLE_COD` | optional | `true` (default). |
| `ENABLE_SIMULATED_PAYMENT` | **must be unset or `false`** | `true` lets customers mark their own orders paid. |
| `REQUIRE_ADMIN_2FA` | leave `true` | See "Locked-out admin" below. |
| `STORE_CONTACT_EMAIL`, `STORE_PHONE`, `STORE_ADDRESS` | recommended | Shown on the Contact page. |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_MODE` | for online payment | Sandbox keys are free. **`SSLCOMMERZ_MODE=live` only after merchant approval**; the dashboard warns while production is still on the sandbox. |
| `COURIER_PROVIDER` | demo only | `mock` invents tracking codes. Leave unset for a real store until a real courier is integrated. |
| `COD_REQUIRE_OTP`, `SMS_PROVIDER` | demo only | `SMS_PROVIDER=demo` shows the code on screen, which proves nothing about the phone. A real SMS provider must be added before real use. |

The admin dashboard's **Integrations** panel shows what is configured and warns if the payment simulator is on or the policy text is still a placeholder.

## 3. First deployment

1. Create the production Supabase project. In **Integrations → Data API**, switch the Data API **off** (the app never uses it; row level security is also enabled as a second lock).
2. Create the public Storage bucket `product-images`.
3. On Vercel, import the repository and set the variables above. Build command: `pnpm prisma migrate deploy && pnpm build`.
4. Deploy. Then seed the first catalogue/delivery options only if you want demo data: `pnpm prisma db seed` (run locally against the production `DIRECT_URL`, once). For a real store, add your own products in the admin instead.
5. Create your account on the live site, verify the email, then promote it from your laptop: `pnpm admin:promote you@your-domain` (with the production `DATABASE_URL`/`DIRECT_URL` in your local `.env`). Sign in and complete two-step verification when asked.
6. Edit `src/content/policies.ts` with your real shipping, returns and terms text, set `POLICIES_REVIEWED = true`, and redeploy.

### Online payment checklist (SSLCOMMERZ)

1. Create a free sandbox account, put the Store ID/password in the hosting variables, keep `SSLCOMMERZ_MODE=sandbox`.
2. Place a test order paying online and use the sandbox test cards shown on the payment page.
3. Check Admin → order → history; the order is **Confirmed** only after the gateway's own validation.
4. The server-to-server notification (IPN) needs a public HTTPS address (`/api/payments/sslcommerz/ipn`); locally only the browser return works, which is enough to confirm a payment.
5. After merchant approval: use the live keys and set `SSLCOMMERZ_MODE=live`. Orders flagged **"Payment needs attention"** mean money arrived that could not be applied (duplicate, late or wrong amount): check the SSLCOMMERZ panel and refund if due.

## 4. Scheduled job (order emails and expired reservations)

`GET /api/cron/maintenance` with `Authorization: Bearer <CRON_SECRET>` releases expired stock reservations and retries failed emails. The app also does this after every order event, so the schedule is a safety net.

- **Vercel Cron** (already in `vercel.json`, daily): Vercel sends the `CRON_SECRET` header for you. Check your plan's cron limits in the Vercel docs; the Hobby plan restricts how often a job may run.
- **Every 5 minutes** (better): Supabase `pg_cron` + `pg_net`, in the SQL editor:

```sql
select cron.schedule('nexora-maintenance', '*/5 * * * *', $$
  select net.http_get(
    url := 'https://YOUR-DOMAIN/api/cron/maintenance',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET')
  );
$$);
```

Check: Admin → Emails shows `sent`, and calling the URL without the header returns 401.

## 5. After every deployment (5-minute smoke test)

1. `https://your-domain/api/health` returns `{"status":"ok"}`.
2. Home, a product page and `/sitemap.xml` load; `/robots.txt` lists `/admin/`.
3. Response headers include `Content-Security-Policy` and `Strict-Transport-Security` (browser DevTools → Network).
4. Place a **cash-on-delivery test order** with a test account; it appears in Admin → Orders and a confirmation email arrives; then cancel it in the admin so stock is restored.
5. Sign in as admin (with the authenticator code) and open the dashboard: Integrations shows no "Check" warning.

## 6. Backups and restore (tested procedure)

Supabase backups depend on your plan (check the current plan page: daily backups, and point-in-time recovery as a paid add-on). **Do not rely on a plan you have not confirmed.** In addition, take your own dump regularly and **practise restoring it**:

```bash
# Backup (custom format, compressed). Use the DIRECT_URL (port 5432), not the pooler.
pg_dump "$DIRECT_URL" -Fc -f nexora-$(date +%F).dump

# Restore into a NEW empty database (never straight over production while testing)
pg_restore --no-owner -d "NEW_DATABASE_URL" nexora-2026-01-01.dump
```

This exact dump → restore cycle was exercised on a copy of the development schema: all rows, the 18 tables, row level security and the CHECK constraints came back intact. Rehearse it on your real project before launch, and store dumps somewhere other than the same account.

## 7. Rollback

- **Bad deploy, database unchanged:** Vercel → Deployments → promote the previous deployment.
- **Bad deploy that included a migration:** migrations here only add things, so the previous code still runs against the new schema. If data is damaged, restore from backup into a new database and switch `DATABASE_URL`.
- Never edit an already-applied migration; add a new one.

## 8. Locked-out admin (lost authenticator and backup codes)

From a trusted machine with the production database URL in `.env`:

```sql
update "user" set "twoFactorEnabled" = false where email = 'admin@your-domain';
delete from two_factor where "userId" = (select id from "user" where email = 'admin@your-domain');
```

Sign in, set up two-step verification again, and consider whether the account was compromised. Setting `REQUIRE_ADMIN_2FA=false` is only a last resort for recovery and must be reverted immediately.

## 9. Secrets that leaked

Rotate immediately: Supabase database password and service-role key, `BETTER_AUTH_SECRET` (signs everyone out), `CRON_SECRET`, Resend key. Then redeploy.
