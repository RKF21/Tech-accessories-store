import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";

import { getCurrentSession } from "@/lib/auth-session";
import { findAdminById, getAdminAccess, type AdminUser } from "@/lib/admin-users";

/** For Server Actions and data access: returns null instead of redirecting. */
export const getAdminUser = cache(async (): Promise<AdminUser | null> => {
  const session = await getCurrentSession();
  return session?.user?.id ? findAdminById(session.user.id) : null;
});

/**
 * For admin pages. Signed-out visitors go to sign-in; signed-in non-admins get
 * a 404 so the existence of the admin area is not confirmed.
 */
export async function requireAdmin(returnTo = "/admin"): Promise<AdminUser> {
  const session = await getCurrentSession();
  if (!session?.user?.id) {
    redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  }
  const access = await getAdminAccess(session.user.id);
  if (access.status === "needs_two_factor") redirect("/account/security?required=admin");
  if (access.status !== "admin") notFound();
  return access.user;
}

/**
 * Defence in depth for admin data access: every admin query calls this, so a
 * page that forgets its own check still cannot read data.
 */
export async function assertAdmin(): Promise<AdminUser> {
  const admin = await getAdminUser();
  if (!admin) notFound();
  return admin;
}
