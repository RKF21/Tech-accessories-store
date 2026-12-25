"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import {
  fail,
  succeed,
  toActionResult,
  UserFacingError,
  type ActionResult,
} from "@/lib/action-result";
import { getCurrentSession } from "@/lib/auth-session";
import { deliveryAddressSchema } from "@/lib/checkout-validation";
import { withSerializableRetry } from "@/lib/prisma-transaction";
import { prisma } from "@/lib/prisma";

const addressIdSchema = z.string().min(1).max(100);
const MAX_SAVED_ADDRESSES = 5;

function refreshAddressPages() {
  revalidatePath("/account");
  revalidatePath("/checkout");
}

export async function createSavedAddress(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  const session = await getCurrentSession();
  if (!session?.user?.id) return fail("Sign in to save a delivery address.");
  const userId = session.user.id;

  const parsed = deliveryAddressSchema.safeParse(raw);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Check the delivery address.");
  }

  const result = await toActionResult(() =>
    withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const count = await tx.address.count({ where: { userId } });
          if (count >= MAX_SAVED_ADDRESSES) {
            throw new UserFacingError(
              `You can save up to ${MAX_SAVED_ADDRESSES} addresses.`,
            );
          }

          return tx.address.create({
            data: {
              ...parsed.data,
              addressLine2: parsed.data.addressLine2 || null,
              postalCode: parsed.data.postalCode || null,
              userId,
            },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      ),
    ),
  );

  if (result.ok) refreshAddressPages();
  return result;
}

export async function deleteSavedAddress(rawId: unknown): Promise<ActionResult> {
  const session = await getCurrentSession();
  if (!session?.user?.id) return fail("Sign in to manage saved addresses.");

  const parsed = addressIdSchema.safeParse(rawId);
  if (!parsed.success) return fail("Choose a valid saved address.");

  // Scoping by both ID and owner prevents one user deleting another's address.
  const { count } = await prisma.address.deleteMany({
    where: { id: parsed.data, userId: session.user.id },
  });
  if (count !== 1) return fail("This saved address could not be found.");

  refreshAddressPages();
  return succeed(undefined);
}
