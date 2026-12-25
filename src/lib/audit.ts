import "server-only";

import type { Prisma } from "@/generated/prisma/client";

export type AuditActor = { id: string | null; email: string };

/** For changes made by the application itself (for example a gateway notification). */
export const SYSTEM_ACTOR: AuditActor = { id: null, email: "system" };

type AuditEntry = {
  action: string;
  entityType: "product" | "order" | "user" | "category";
  entityId: string;
  details?: Prisma.InputJsonValue;
};

/**
 * Write an audit record inside the caller's transaction, so a change and its
 * audit entry either both commit or both roll back.
 */
export async function recordAudit(
  tx: Prisma.TransactionClient,
  actor: AuditActor,
  entry: AuditEntry,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: actor.id,
      actorEmail: actor.email,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: entry.details,
    },
  });
}
