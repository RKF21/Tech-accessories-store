import { createHmac, timingSafeEqual } from "node:crypto";

export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_SENDS = 3;
export const OTP_RESEND_COOLDOWN_SECONDS = 30;

type Env = Record<string, string | undefined>;

/** Cash-on-delivery orders must be confirmed with a code sent to the customer's phone. */
export const isOtpRequired = (env: Env = process.env) => env.COD_REQUIRE_OTP === "true";

/** "demo" shows the code on screen instead of sending an SMS. No real SMS provider is wired in yet. */
export const isDemoSms = (env: Env = process.env) => env.SMS_PROVIDER === "demo";

/**
 * The 6-digit code for one send of one order, derived from a server secret so
 * it never has to be stored. A resend increases `sends` and so changes the code.
 */
export function deriveOtp(
  orderId: string,
  sends: number,
  secret = process.env.BETTER_AUTH_SECRET ?? "",
): string {
  const digest = createHmac("sha256", secret).update(`otp:${orderId}:${sends}`).digest();
  return String(digest.readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

/** Constant-time comparison, so response timing reveals nothing about the code. */
export function otpMatches(expected: string, submitted: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(submitted.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** "01712345678" -> "••••••••678" */
export function maskPhone(phone: string): string {
  return phone.length <= 3 ? phone : `${"•".repeat(phone.length - 3)}${phone.slice(-3)}`;
}
