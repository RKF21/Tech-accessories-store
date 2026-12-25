import "server-only";

import { UserFacingError } from "@/lib/action-result";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export type AdminUser = { id: string; email: string; name: string };

/** Administrators must use two-factor authentication unless explicitly switched off. */
export const adminTwoFactorRequired = (
  env: Record<string, string | undefined> = process.env,
) => env.REQUIRE_ADMIN_2FA !== "false";

export type AdminAccess =
  | { status: "none" }
  | { status: "needs_two_factor" }
  | { status: "admin"; user: AdminUser };

/**
 * The database is the source of truth for roles. The session cookie only
 * proves who someone is, never what they may do, so a demoted admin loses
 * access immediately. An administrator without two-factor enabled is kept out
 * of every admin screen and action until they set it up.
 */
export async function getAdminAccess(
  userId: string,
  requireTwoFactor = adminTwoFactorRequired(),
): Promise<AdminAccess> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      emailVerified: true,
      twoFactorEnabled: true,
    },
  });
  if (!user || user.role !== "ADMIN" || !user.emailVerified) return { status: "none" };
  if (requireTwoFactor && !user.twoFactorEnabled) return { status: "needs_two_factor" };
  return { status: "admin", user: { id: user.id, email: user.email, name: user.name } };
}

export async function findAdminById(
  userId: string,
  requireTwoFactor?: boolean,
): Promise<AdminUser | null> {
  const access = await getAdminAccess(userId, requireTwoFactor);
  return access.status === "admin" ? access.user : null;
}

/**
 * Grant the ADMIN role. There is deliberately no web UI for this: the first
 * administrator is created from a trusted terminal (`pnpm admin:promote`).
 * Only an existing, email-verified account can be promoted.
 */
export async function promoteToAdmin(email: string) {
  const normalized = email.trim().toLowerCase();

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { email: normalized },
      select: { id: true, email: true, role: true, emailVerified: true },
    });
    if (!user) throw new UserFacingError("No account exists with that email.");
    if (!user.emailVerified) {
      throw new UserFacingError("That account has not verified its email yet.");
    }
    if (user.role === "ADMIN") return { id: user.id, changed: false };

    await tx.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    await recordAudit(
      tx,
      { id: user.id, email: user.email },
      {
        action: "user.promote_admin",
        entityType: "user",
        entityId: user.id,
        details: { via: "cli" },
      },
    );
    return { id: user.id, changed: true };
  });
}
