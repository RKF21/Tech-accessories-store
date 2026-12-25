/**
 * The address this app is served from, used for links that other servers call
 * back (payment returns and notifications). It is BETTER_AUTH_URL, which is
 * already required and is localhost in development, so a placeholder
 * SITE_URL can never send a customer to a wrong address.
 */
export const getAppUrl = (env: Record<string, string | undefined> = process.env) =>
  (env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/+$/, "");
