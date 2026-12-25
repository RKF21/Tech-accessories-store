import { POLICIES_REVIEWED } from "@/content/policies";

type Env = Record<string, string | undefined>;

export type IntegrationStatus = {
  name: string;
  state: "on" | "off" | "warn";
  detail: string;
};

/**
 * What is configured, shown on the admin dashboard so a missing key is never a
 * silent mystery. Reports only whether a value is set, never the value.
 */
export function getIntegrationStatus(
  env: Env = process.env,
  policiesReviewed: boolean = POLICIES_REVIEWED,
): IntegrationStatus[] {
  const has = (...names: string[]) => names.every((name) => Boolean(env[name]));
  const production = env.NODE_ENV === "production";

  return [
    has("RESEND_API_KEY", "EMAIL_FROM")
      ? { name: "Order & account emails", state: "on", detail: "Resend is configured." }
      : {
          name: "Order & account emails",
          state: "off",
          detail:
            "Set RESEND_API_KEY and EMAIL_FROM. Emails queue and fail visibly until then.",
        },
    has("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY")
      ? {
          name: "Product image uploads",
          state: "on",
          detail: "Supabase Storage is configured.",
        }
      : {
          name: "Product image uploads",
          state: "off",
          detail:
            "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY and create a public bucket.",
        },
    policiesReviewed
      ? { name: "Policy pages", state: "on", detail: "Reviewed by the store owner." }
      : {
          name: "Policy pages",
          state: "warn",
          detail:
            "Still placeholder text. Edit src/content/policies.ts, then set POLICIES_REVIEWED to true.",
        },
    has("CRON_SECRET")
      ? {
          name: "Maintenance job",
          state: "on",
          detail: "Protected by CRON_SECRET. Make sure a scheduler calls it.",
        }
      : {
          name: "Maintenance job",
          state: "off",
          detail:
            "Set CRON_SECRET (32+ characters) so expired reservations and email retries can run.",
        },
    env.ENABLE_SIMULATED_PAYMENT === "true"
      ? {
          name: "Test payment simulator",
          state: production ? "warn" : "on",
          detail: production
            ? "ON in production: customers can mark their own orders as paid. Turn it off for real sales."
            : "On (development only).",
        }
      : {
          name: "Test payment simulator",
          state: "off",
          detail: "Off, as it should be for real sales.",
        },
    paymentGatewayStatus(env, production),
    courierStatus(env, production),
    otpStatus(env, production),
  ];
}

function paymentGatewayStatus(env: Env, production: boolean): IntegrationStatus {
  const name = "Online payments (SSLCOMMERZ)";
  if (!env.SSLCOMMERZ_STORE_ID?.trim() || !env.SSLCOMMERZ_STORE_PASSWORD?.trim()) {
    return {
      name,
      state: "off",
      detail:
        "Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD (sandbox keys are free).",
    };
  }
  if (env.SSLCOMMERZ_MODE === "live")
    return { name, state: "on", detail: "Live mode: real payments." };
  return production
    ? {
        name,
        state: "warn",
        detail:
          "Sandbox mode in production: customers can only pay with test cards. Set SSLCOMMERZ_MODE=live after merchant approval.",
      }
    : { name, state: "on", detail: "Sandbox mode: test cards only, no real money." };
}

function courierStatus(env: Env, production: boolean): IntegrationStatus {
  const name = "Courier booking";
  if (env.COURIER_PROVIDER !== "mock") {
    return {
      name,
      state: "off",
      detail:
        "Set COURIER_PROVIDER=mock for a demo courier (no real courier is integrated yet).",
    };
  }
  return production
    ? {
        name,
        state: "warn",
        detail:
          "Demo courier in production: it books nothing and its tracking codes are made up.",
      }
    : { name, state: "on", detail: "Demo courier (development)." };
}

function otpStatus(env: Env, production: boolean): IntegrationStatus {
  const name = "Cash-on-delivery phone confirmation";
  if (env.COD_REQUIRE_OTP !== "true") {
    return {
      name,
      state: "off",
      detail:
        "Set COD_REQUIRE_OTP=true to require a one-time code for cash-on-delivery orders.",
    };
  }
  if (env.SMS_PROVIDER !== "demo") {
    return {
      name,
      state: "warn",
      detail:
        "Required, but no SMS provider is configured, so customers cannot receive codes.",
    };
  }
  return production
    ? {
        name,
        state: "warn",
        detail:
          "Demo mode in production: the code is shown on screen, not sent by SMS, so it proves nothing.",
      }
    : {
        name,
        state: "on",
        detail: "Demo mode: the code is shown on screen instead of an SMS.",
      };
}
