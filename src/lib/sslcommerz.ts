/**
 * Minimal SSLCOMMERZ client: create a payment session and validate a payment.
 * Endpoints and field names follow the SSLCOMMERZ v4 API (session:
 * /gwprocess/v4/api.php, validation: /validator/api/validationserverAPI.php).
 * `fetch` is injectable so the logic can be tested without the network.
 */
export type SslcommerzConfig = {
  storeId: string;
  storePassword: string;
  baseUrl: string;
  live: boolean;
};

export const SANDBOX_URL = "https://sandbox.sslcommerz.com";
export const LIVE_URL = "https://securepay.sslcommerz.com";

type Env = Record<string, string | undefined>;

export function getSslcommerzConfig(env: Env = process.env): SslcommerzConfig | null {
  const storeId = env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = env.SSLCOMMERZ_STORE_PASSWORD?.trim();
  if (!storeId || !storePassword) return null;

  // Real money is only ever taken when SSLCOMMERZ_MODE is exactly "live".
  const live = env.SSLCOMMERZ_MODE === "live";
  const baseUrl = (
    env.SSLCOMMERZ_BASE_URL?.trim() || (live ? LIVE_URL : SANDBOX_URL)
  ).replace(/\/+$/, "");
  return { storeId, storePassword, baseUrl, live };
}

export type SessionInput = {
  tranId: string;
  amountTk: number;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    postalCode: string;
  };
  description: string;
  itemCount: number;
};

type Fetch = typeof fetch;

export async function createSession(
  config: SslcommerzConfig,
  input: SessionInput,
  fetchImpl: Fetch = fetch,
): Promise<{ gatewayUrl: string; sessionKey: string }> {
  const body = new URLSearchParams({
    store_id: config.storeId,
    store_passwd: config.storePassword,
    total_amount: input.amountTk.toFixed(2),
    currency: "BDT",
    tran_id: input.tranId,
    success_url: input.successUrl,
    fail_url: input.failUrl,
    cancel_url: input.cancelUrl,
    ipn_url: input.ipnUrl,
    cus_name: input.customer.name,
    cus_email: input.customer.email,
    cus_phone: input.customer.phone,
    cus_add1: input.customer.address,
    cus_city: input.customer.city,
    cus_postcode: input.customer.postalCode || "1000",
    cus_country: "Bangladesh",
    ship_name: input.customer.name,
    ship_add1: input.customer.address,
    ship_city: input.customer.city,
    ship_postcode: input.customer.postalCode || "1000",
    ship_country: "Bangladesh",
    shipping_method: "Courier",
    num_of_item: String(input.itemCount),
    product_name: input.description,
    product_category: "Electronic",
    product_profile: "physical-goods",
  });

  const response = await fetchImpl(`${config.baseUrl}/gwprocess/v4/api.php`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`SSLCOMMERZ session request failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    status?: string;
    failedreason?: string;
    GatewayPageURL?: string;
    sessionkey?: string;
  };
  if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new Error(
      `SSLCOMMERZ refused the session: ${data.failedreason ?? data.status ?? "no reason given"}`,
    );
  }
  return { gatewayUrl: data.GatewayPageURL, sessionKey: data.sessionkey ?? "" };
}

export type ValidatedPayment = {
  status: string;
  tranId: string;
  valId: string;
  /** Amount in paisa, so money is never compared as a float. */
  amountPaisa: number;
  currency: string;
};

/**
 * Ask SSLCOMMERZ whether a payment is real. The body posted to our URLs is
 * never trusted; only this server-to-server answer is.
 */
export async function validatePayment(
  config: SslcommerzConfig,
  valId: string,
  fetchImpl: Fetch = fetch,
): Promise<ValidatedPayment> {
  const query = new URLSearchParams({
    val_id: valId,
    store_id: config.storeId,
    store_passwd: config.storePassword,
    format: "json",
  });
  const response = await fetchImpl(
    `${config.baseUrl}/validator/api/validationserverAPI.php?${query}`,
    { signal: AbortSignal.timeout(15_000) },
  );
  if (!response.ok)
    throw new Error(`SSLCOMMERZ validation failed with HTTP ${response.status}`);

  const data = (await response.json()) as Record<string, string | undefined>;
  return {
    status: String(data.status ?? ""),
    tranId: String(data.tran_id ?? ""),
    valId: String(data.val_id ?? valId),
    amountPaisa: Math.round(Number(data.amount) * 100),
    currency: String(data.currency_type ?? data.currency ?? ""),
  };
}
