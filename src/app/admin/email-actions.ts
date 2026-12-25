"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { formError, formSuccess, type FormState } from "@/lib/action-result";
import { getAdminUser } from "@/lib/admin-auth";
import { flushEmailOutbox } from "@/lib/email-outbox";
import { prisma } from "@/lib/prisma";

/** Give a failed email another full set of attempts (e.g. after fixing the sender domain). */
export async function retryEmailAction(rawId: unknown): Promise<FormState> {
  if (!(await getAdminUser())) return formError("You don't have permission to do that.");

  const id = z.string().min(1).max(100).safeParse(rawId);
  if (!id.success) return formError("Invalid email.");

  const reset = await prisma.emailOutbox.updateMany({
    where: { id: id.data, status: "FAILED" },
    data: { status: "PENDING", attempts: 0, lastError: null },
  });
  if (reset.count !== 1) return formError("Only failed emails can be retried.");

  after(() => flushEmailOutbox());
  revalidatePath("/admin", "layout");
  return formSuccess("Retrying now.");
}
