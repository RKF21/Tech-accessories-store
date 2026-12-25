"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  formError,
  formSuccess,
  UserFacingError,
  type FormState,
} from "@/lib/action-result";
import { cancelCourierBooking, bookCourier } from "@/lib/admin-courier";
import { getAdminUser } from "@/lib/admin-auth";
import { getCourierProvider } from "@/lib/courier";

const idSchema = z.string().min(1).max(100);

async function run(
  rawOrderId: unknown,
  task: (
    admin: NonNullable<Awaited<ReturnType<typeof getAdminUser>>>,
    orderId: string,
  ) => Promise<string>,
): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return formError("You don't have permission to do that.");
  const orderId = idSchema.safeParse(rawOrderId);
  if (!orderId.success) return formError("Invalid order.");

  try {
    const message = await task(admin, orderId.data);
    revalidatePath("/admin", "layout");
    revalidatePath("/account/orders", "layout");
    return formSuccess(message);
  } catch (error) {
    if (error instanceof UserFacingError) return formError(error.message);
    throw error;
  }
}

export async function bookCourierAction(orderId: unknown): Promise<FormState> {
  return run(orderId, async (admin, id) => {
    const provider = getCourierProvider();
    if (!provider) throw new UserFacingError("Courier booking is not set up.");
    const { trackingCode } = await bookCourier(admin, provider, id);
    return `Courier booked. Tracking code ${trackingCode}.`;
  });
}

export async function cancelCourierAction(orderId: unknown): Promise<FormState> {
  return run(orderId, async (admin, id) => {
    await cancelCourierBooking(admin, id);
    return "Courier booking cancelled.";
  });
}
