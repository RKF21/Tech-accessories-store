"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import {
  formError,
  formSuccess,
  UserFacingError,
  type FormState,
} from "@/lib/action-result";
import { getAdminUser } from "@/lib/admin-auth";
import { changeFulfillment } from "@/lib/admin-orders";
import { flushEmailOutbox } from "@/lib/email-outbox";

const changeSchema = z.object({
  orderId: z.string().trim().min(1).max(100),
  to: z.enum([
    "PROCESSING",
    "SHIPPED",
    "DELIVERED",
    "DELIVERY_FAILED",
    "RETURNED",
    "CANCELLED",
  ]),
  note: z.string().trim().max(300),
});

export async function changeFulfillmentAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return formError("You don't have permission to do that.");

  const parsed = changeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return formError("Invalid order update.");

  try {
    const result = await changeFulfillment(admin, parsed.data);
    after(() => flushEmailOutbox());
    revalidatePath("/admin", "layout");
    revalidatePath("/account/orders", "layout");
    return formSuccess(
      result.refundRequired
        ? "Order updated. This order was already paid online, so a refund must be arranged manually."
        : "Order updated.",
    );
  } catch (error) {
    if (error instanceof UserFacingError) return formError(error.message);
    throw error;
  }
}
