# Phase 4 checkout hardening — apply guide

**Patch date:** 5 November 2026  
**Target:** Existing NEXORA repository (Next.js 16.4.2 / Prisma 7.10.1 / pnpm 12.9.1)  
**Scope:** Simulated online payment only. This patch does not connect a live gateway or enable COD.

## 1. Safety before applying

- Make a copy/backup of the repository and database before applying the migration.
- Do not replace `.env`, `node_modules`, `.next`, `.git`, or the generated Prisma client with files from this patch.
- The new migration adds database constraints. It will fail rather than silently rewrite existing negative or inconsistent money/stock data.
- Run the following read-only checks in the Supabase SQL editor before migration. All four counts should be `0`:

```sql
SELECT COUNT(*) AS invalid_products
FROM "Product"
WHERE "priceTk" < 0
   OR ("compareAtPriceTk" IS NOT NULL AND "compareAtPriceTk" < 0)
   OR "stockQuantity" < 0;

SELECT COUNT(*) AS invalid_delivery_options
FROM "delivery_option"
WHERE "feeTk" < 0;

SELECT COUNT(*) AS invalid_orders
FROM "store_order"
WHERE "deliveryFeeTk" < 0
   OR "subtotalTk" < 0
   OR "totalTk" < 0
   OR "totalTk"::BIGINT <> "subtotalTk"::BIGINT + "deliveryFeeTk"::BIGINT;

SELECT COUNT(*) AS invalid_order_items
FROM "order_item"
WHERE "unitPriceTk" < 0
   OR "quantity" NOT BETWEEN 1 AND 20
   OR "lineTotalTk"::BIGINT <> "unitPriceTk"::BIGINT * "quantity"::BIGINT;
```

If any count is non-zero, stop and inspect those rows before applying the migration. Do not paste customer data or secrets into chat.

Also inspect existing pending orders before migration:

```sql
SELECT "id", "orderNumber", "status", "createdAt"
FROM "store_order"
WHERE "status" = 'PENDING_PAYMENT'
ORDER BY "createdAt" ASC;
```

The migration backfills `expiresAt` as `createdAt + 30 minutes`. Therefore, older pending test orders will be eligible for expiry and stock release after deployment. This is intentional reservation cleanup; inspect the list first so you know which development orders will be cancelled.

## 2. Copy the patch

Extract this patch ZIP into the project root:

`E:\Web Development\Next JS\tech-accessories-store`

Allow files to merge/overwrite at their matching paths. The patch contains only the changed project files and the new migration. Keep your `.env` unchanged.

## 3. Apply the migration and regenerate Prisma Client

Run these commands from the project root in Windows CMD:

```cmd
pnpm.cmd prisma format
pnpm.cmd prisma validate
pnpm.cmd prisma migrate deploy
pnpm.cmd prisma migrate status
pnpm.cmd prisma generate
```

Expected result: the new migration `20261105010000_harden_checkout_lifecycle` is applied and Prisma reports the schema is up to date.

## 4. Create the demo delivery option

Run:

```cmd
pnpm.cmd seed:delivery
```

This creates `DEMO_STANDARD` only if it does not exist. It uses a zero fee and explicitly says it is a development-only option, not a real delivery promise. Existing configuration with that code is preserved. Do not run the full product seed just to create this option.

## 5. Add the protected expiry secret

Generate a secret locally:

```cmd
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Add the generated value to your local `.env` file (do not send it to ChatGPT):

```env
CRON_SECRET="paste-the-generated-value-here"
```

Restart the development server after changing `.env`.

The protected route is:

- `POST /api/cron/expire-pending-orders`
- `GET /api/cron/expire-pending-orders`

It requires `Authorization: Bearer <CRON_SECRET>`. A request without the correct secret should return HTTP 401.

Local test command (replace the placeholder only in your terminal):

```cmd
curl.exe -i -X POST http://localhost:3000/api/cron/expire-pending-orders -H "Authorization: Bearer YOUR_CRON_SECRET"
```

The endpoint processes up to 100 expired pending orders per request. Checkout and order-history reads also run a bounded opportunistic cleanup. **A deployment scheduler is still required** to release reservations when there is no customer traffic. Once the hosting provider is selected, schedule this endpoint every five minutes using its cron facility and store `CRON_SECRET` as a server-only secret.

## 6. Run project checks

```cmd
pnpm.cmd test
pnpm.cmd exec tsc --noEmit
pnpm.cmd lint
pnpm.cmd build
```

The included automated tests cover Zod validation and allowed payment-simulation input values. They do not replace the database and browser scenarios below.

## 7. Runtime verification

Use development/test accounts and demo products only. Do not use real customer data.

1. **Successful payment:** Add an in-stock product, checkout, simulate success. Confirm order status is `CONFIRMED`, latest payment is `SUCCEEDED`, and reserved stock remains deducted.
2. **Failed payment and retry:** Create another order, simulate failure. Confirm order remains `PENDING_PAYMENT`, payment is `FAILED`, and stock remains reserved. Click success with a new attempt; confirm the order and payment become confirmed/succeeded.
3. **Cancellation:** Create another order, cancel it. Confirm order and fulfilment are `CANCELLED`, payment attempt is `CANCELLED`, and stock returns to its pre-order value exactly once. Refresh/replay the same cancellation request if testing through a request tool; stock must not increase again.
4. **Checkout idempotency:** In one browser tab, submit checkout and interrupt the response in browser DevTools after the request is sent. Refresh the checkout page; it should find the existing user-owned order by the saved checkout key and resume its payment page without asking for delivery details again. Confirm only one order exists for that attempt. Same key with changed details must be rejected.
5. **Saved address:** Select one of the signed-in user's saved addresses. Confirm fields populate. Try another user's address ID using a direct server request; the server must reject it.
6. **Order privacy:** Sign in as User A and note an order ID. Sign in as User B and request that ID; the result must not expose User A's order.
7. **Reservation expiry:** Create a pending order. In Prisma Studio, set that test order's `expiresAt` to a past time. Call the protected cron endpoint. Confirm the order/payment/fulfilment are cancelled and stock is restored once.
8. **Stock race:** In an isolated development database, set a product to one unit and place two checkouts for that product concurrently from separate accounts/sessions. At most one order may reserve the unit; stock must never become negative.
9. **Snapshots:** After a test order is created, edit/archive/delete its product if your schema/admin workflow permits. The order's stored product name, SKU and price snapshot must remain readable.
10. **Return URL:** Open `/checkout/success?order=...` for an unpaid order. It must not confirm or change payment state.

Record actual outcomes in `CHECKLIST.md`; do not tick a test merely because the page renders.

After the patch compiles and the runtime scenarios pass, use `PHASE4-SECURITY-REVIEW-PROMPT.md` to ask Claude for an independent review of the applied diff. Claude's role is review only; do not ask it to build a second version of this feature.

## 8. What is intentionally not enabled

- No live SSLCOMMERZ or other gateway integration.
- No card number/CVV collection.
- No COD checkout option. The separate fulfilment status prepares the data model for it but does not implement its operational workflow.
- No invented real delivery area, fee or delivery-time promise.

## 9. If a command fails

Stop at the first failing command. Share the full error output and the command that produced it. Never share `.env`, database URLs, API keys, `CRON_SECRET`, or customer data. Do not run `migrate reset`, `db push`, `git clean`, or `git reset --hard` as a workaround.
