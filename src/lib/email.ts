import "server-only";

import { Resend } from "resend";

type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Resend de-duplicates sends that share a key, so retries can't double-send. */
  idempotencyKey?: string;
};

/** Send one email. Throws on any failure so callers (the outbox) can retry. */
export async function sendEmail({
  to,
  subject,
  text,
  html,
  idempotencyKey,
}: EmailMessage): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  // Email is an optional external service during local development.
  // Missing configuration must not prevent the storefront/auth module loading.
  if (!apiKey || !from) {
    throw new Error("Email is not configured. Set RESEND_API_KEY and EMAIL_FROM.");
  }

  const { error } = await new Resend(apiKey).emails.send(
    { from, to, subject, text, html },
    idempotencyKey ? { idempotencyKey } : undefined,
  );

  if (error) {
    // Provider status and message only: never the API key or the email body.
    throw new Error(`${error.name} ${error.statusCode ?? "no-status"}: ${error.message}`);
  }
}

/**
 * Authentication emails are fire-and-forget (Better Auth must not wait on, or
 * leak the outcome of, email delivery), so failures are logged, not thrown.
 */
export async function sendAuthEmail(message: Omit<EmailMessage, "idempotencyKey">) {
  try {
    await sendEmail(message);
  } catch (error) {
    console.error(
      "Authentication email delivery failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
  }
}
