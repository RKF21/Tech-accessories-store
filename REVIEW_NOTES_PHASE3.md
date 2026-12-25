# Phase 3 patch review notes

## Changes
- Added shared Zod schemas for email, signup, sign-in and password recovery input.
- Added `/forgot-password` and `/reset-password` client experiences using Better Auth's documented `requestPasswordReset` and `resetPassword` client methods.
- Added server-side Zod validation for Better Auth secret and base URL.
- Added instructions to wire Zod into the existing auth form and auth config before merging this patch.

## Important integration steps
1. Run `pnpm add zod`.
2. Update `src/lib/auth.ts` to import `env` from `@/lib/env`, use `env.BETTER_AUTH_SECRET` and `env.BETTER_AUTH_URL`, and set `revokeSessionsOnPasswordReset: true` inside `emailAndPassword`.
3. In `src/components/auth/auth-form.tsx`, replace the handwritten name/email/password validation with `signUpSchema.safeParse(...)` / `signInSchema.safeParse(...)` from `@/lib/auth-validation`. Keep the existing Better Auth calls and cart merge logic unchanged.
4. Add a Forgot password link from the sign-in form to `/forgot-password`.
5. Run typecheck, lint and build. The uploaded archive does not include a `typecheck` script; use `pnpm exec tsc --noEmit`.

## Verification status
This patch has not been run against the user's local Node/pnpm/Supabase/Resend environment. Do not mark password recovery or Phase 3 complete until the user tests reset request, delivery, token validity/expiry, password update, old-password rejection, and sign-in with the new password.
