# Phase 4 syntax correction

This patch replaces four files from the Phase 4 implementation archive. It fixes Prisma enum formatting and a malformed nested Prisma include expression, and removes unused imports.

Extract into the project root and overwrite matching files. No database migration was applied by this correction.

Then run:

```cmd
pnpm.cmd prisma validate
pnpm.cmd prisma migrate deploy
pnpm.cmd prisma generate
pnpm.cmd exec tsc --noEmit
pnpm.cmd lint
```

Only run `pnpm.cmd build` after these checks pass.
