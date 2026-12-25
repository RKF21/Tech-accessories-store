type Options = {
  /** True only for a real HTTPS site (not localhost): enables HSTS and upgrade-insecure-requests. */
  httpsSite: boolean;
  /** `next dev` needs eval for hot reloading and a websocket for HMR. */
  isDev: boolean;
  /** Host that serves product images (Supabase Storage), if configured. */
  storageHost: string | null;
  /**
   * Next.js streams small inline scripts (React's hydration data) whose content
   * differs per request, so they cannot be hashed ahead of time, and a nonce
   * would force every page to be dynamically rendered (incompatible with Cache
   * Components). A strict `script-src 'self'` was tried and breaks hydration.
   * Everything else in the policy stays strict.
   */
  allowInlineScripts: boolean;
};

export type HeaderEntry = { key: string; value: string };

export function buildContentSecurityPolicy({
  isDev,
  storageHost,
  allowInlineScripts,
  httpsSite,
}: Options) {
  const directives = [
    "default-src 'self'",
    `script-src 'self'${allowInlineScripts ? " 'unsafe-inline'" : ""}${isDev ? " 'unsafe-eval'" : ""}`,
    // React and next/image set inline style attributes; styles cannot run code.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${storageHost ? ` https://${storageHost}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (httpsSite) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

/** Headers sent with every response. */
export function buildSecurityHeaders(options: Options): HeaderEntry[] {
  const headers: HeaderEntry[] = [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  // HSTS tells browsers to refuse plain HTTP; meaningless (and risky) on localhost.
  if (options.httpsSite) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    });
  }
  return headers;
}
