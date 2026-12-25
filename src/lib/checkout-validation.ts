import { z } from "zod";

import { PAYMENT_METHODS } from "./payment-config";

const bangladeshMobileNumber = /^(?:\+?8801|01)[3-9]\d{8}$/;

export const deliveryAddressSchema = z.object({
  recipientName: z.string().trim().min(2).max(100),
  phone: z
    .string()
    .trim()
    .regex(bangladeshMobileNumber, "Enter a valid Bangladesh mobile number."),
  addressLine1: z.string().trim().min(5).max(180),
  addressLine2: z.string().trim().max(180).nullable().optional(),
  area: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().max(20).nullable().optional(),
});

export const checkoutSchema = deliveryAddressSchema.extend({
  savedAddressId: z.string().max(100).optional().or(z.literal("")),
  deliveryOptionId: z.string().min(1).max(100),
  paymentMethod: z.enum(PAYMENT_METHODS),
  checkoutKey: z.string().uuid(),
});

export const paymentSimulationSchema = z.object({
  orderId: z.string().min(1).max(100),
  outcome: z.enum(["success", "failure", "cancel"]),
  requestKey: z.string().uuid(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type PaymentSimulationInput = z.infer<typeof paymentSimulationSchema>;
