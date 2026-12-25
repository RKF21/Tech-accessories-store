export const PAYMENT_METHODS = ["COD", "SSLCOMMERZ", "SIMULATED_ONLINE"] as const;
export type PaymentMethodCode = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<
  PaymentMethodCode,
  { name: string; description: string }
> = {
  COD: {
    name: "Cash on delivery",
    description: "Pay in cash when your order arrives.",
  },
  SSLCOMMERZ: {
    name: "Pay online (cards & mobile banking)",
    description: "Pay securely on the SSLCOMMERZ payment page.",
  },
  SIMULATED_ONLINE: {
    name: "Test online payment",
    description: "Development simulator. No real money is charged.",
  },
};

type Env = Record<string, string | undefined>;

/**
 * Cash on delivery is on unless explicitly disabled. The simulator is OFF
 * unless explicitly enabled, so a deployment that forgets to configure
 * payments can never mark orders paid without payment.
 */
export function getEnabledPaymentMethods(env: Env = process.env): PaymentMethodCode[] {
  const methods: PaymentMethodCode[] = [];
  if (env.ENABLE_COD !== "false") methods.push("COD");
  if (env.SSLCOMMERZ_STORE_ID?.trim() && env.SSLCOMMERZ_STORE_PASSWORD?.trim()) {
    methods.push("SSLCOMMERZ");
  }
  if (env.ENABLE_SIMULATED_PAYMENT === "true") methods.push("SIMULATED_ONLINE");
  return methods;
}

export function isPaymentMethodEnabled(
  method: PaymentMethodCode,
  env: Env = process.env,
): boolean {
  return getEnabledPaymentMethods(env).includes(method);
}
