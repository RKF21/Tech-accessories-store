# Independent Phase 4 review prompt (review only — do not implement)

You are the independent reviewer for the NEXORA Phase 4 checkout hardening patch. ChatGPT is the primary builder. Do not create a competing implementation, rewrite files, or suggest broad architectural changes without a concrete defect.

Review the actual applied local diff, especially:

- `src/app/checkout-actions.ts`
- `src/lib/expire-pending-orders.ts`
- `src/lib/prisma-transaction.ts`
- `src/lib/checkout-validation.ts`
- `src/components/checkout/checkout-form.tsx`
- `src/components/checkout/payment-simulator.tsx`
- `src/app/api/cron/expire-pending-orders/route.ts`
- `prisma/schema.prisma`
- `prisma/migrations/20261105010000_harden_checkout_lifecycle/migration.sql`

Check specifically:

1. Whether checkout idempotency survives a lost response/refresh and rejects a changed request fingerprint.
2. Whether the idempotency key scope can collide across users.
3. Whether Serializable transaction retries and unique-constraint races are handled safely.
4. Whether payment success, failure, cancellation and expiry have valid conditional transitions.
5. Whether cancellation/expiry can ever restore stock twice or fail to restore it after the order transition commits.
6. Whether concurrent success/cancel/expiry requests can leave order and payment status inconsistent.
7. Whether saved addresses are resolved using the authenticated user's ID and revalidated on the server.
8. Whether order reads and payment mutations enforce user ownership.
9. Whether the cron endpoint has adequate secret handling and safe failure responses.
10. Whether the migration matches the Prisma schema, existing table names, data backfill and database constraints.
11. Whether order snapshots remain independent of Product deletion.
12. Whether future COD can use separate payment and fulfilment lifecycles without implying COD is enabled now.

Output only actionable findings, each with severity (`BLOCKER`, `HIGH`, `MEDIUM`, `LOW`), exact file/line evidence, exploit or failure scenario, and a minimal correction. If no issue is found in an area, say so explicitly. Do not claim that code is secure or production-ready; this is a code review, not a runtime penetration test.
