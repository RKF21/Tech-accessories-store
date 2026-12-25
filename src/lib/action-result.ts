/**
 * Server Actions return expected failures as values. Next.js replaces the
 * message of any thrown server error with a generic digest in production, so a
 * thrown "Your cart is empty" would never reach the customer.
 */
export type ActionResult<T = void> =
  { ok: true; data: T } | { ok: false; message: string };

export function succeed<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(message: string): ActionResult<T> {
  return { ok: false, message };
}

/**
 * An expected, customer-safe failure (empty cart, out of stock, ...).
 * Thrown inside transactions so they roll back, then converted to a result.
 * Any other error is unexpected and must propagate to the error boundary.
 */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

export async function toActionResult<T>(
  operation: () => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    return succeed(await operation());
  } catch (error) {
    if (error instanceof UserFacingError) return fail(error.message);
    throw error;
  }
}

/** A {@link UserFacingError} that belongs to one form field. */
export class FieldError extends UserFacingError {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = "FieldError";
  }
}

/** State shared by every admin form built on `useActionState`. */
export type FormState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors: Record<string, string>;
};

export const INITIAL_FORM_STATE: FormState = {
  status: "idle",
  message: "",
  fieldErrors: {},
};

export function formError(
  message: string,
  fieldErrors: Record<string, string> = {},
): FormState {
  return { status: "error", message, fieldErrors };
}

export function formSuccess(message: string): FormState {
  return { status: "success", message, fieldErrors: {} };
}
