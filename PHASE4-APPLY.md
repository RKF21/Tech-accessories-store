# Phase 4 implementation patch — historical apply notes

> **Historical note:** This file describes the earlier Phase 4 implementation patch and is retained as development history. It predates the later checkout-hardening changes and saved-address UI. For current setup and verification, follow `SETUP.md`, `STATUS.md`, and `PHASE4-HARDENING-APPLY.md`. Do not use this file as the authoritative current status.


This patch is built on the Phase 3 integrated code archive supplied in the project. Extract into the repository root and allow these files to merge/replace by path. Do not replace `.env` or `pnpm-lock.yaml`.

## Commands (Windows CMD, from project root)

```cmd
pnpm.cmd install
pnpm.cmd prisma migrate deploy
pnpm.cmd prisma generate
pnpm.cmd exec tsc --noEmit
pnpm.cmd lint
pnpm.cmd build
```

## Required demo delivery configuration

The migration intentionally does not insert fictional shipping prices or delivery promises. Before checkout testing, create at least one active `DeliveryOption` row in Supabase using Prisma Studio:

```cmd
pnpm.cmd prisma studio
```

Create one row with `code=DEMO_STANDARD`, `name=Demo standard delivery`, `description=Development-only delivery option; not a real delivery promise.`, `feeTk=0`, `isActive=true`. This zero fee is only to exercise the development flow; replace it with approved policy before any public release. Do not tell customers this is a real delivery fee.

## Important limitations / review gates

- The simulator is not a real payment gateway. No live charge is possible through this feature.
- Pending orders reserve inventory. Cancel releases inventory. Failed payment remains pending/unpaid and can be retried in the current simulator. A production implementation needs a scheduled expiry/reconciliation process to release abandoned pending reservations.
- COD is represented only as a future enum value; it is not selectable or operational.
- A unique checkout key prevents duplicate orders only when the same key is reused. The UI currently creates a fresh key per explicit submit; disable/double-submit is handled in the UI, but retry across reloads is not yet backed by a persistent checkout draft key.
- Serializable transaction behavior and concurrent stock reservation must be exercised against the actual PostgreSQL/Supabase database. Do not claim race-safety until those tests pass.
- The patch has not been run against the user's local branch. Treat TypeScript/lint/build/migration as pending until their output is reviewed.
