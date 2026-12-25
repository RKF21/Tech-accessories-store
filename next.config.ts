import type { NextConfig } from "next";

import { buildSecurityHeaders } from "./src/lib/security-headers";

// Product images are served from the public Supabase Storage bucket.
const storageHost = process.env.SUPABASE_URL
  ? new URL(process.env.SUPABASE_URL).hostname
  : null;
const isDev = process.env.NODE_ENV !== "production";
// HSTS / upgrade-insecure-requests only make sense on the real HTTPS domain.
const siteUrl = process.env.SITE_URL ? new URL(process.env.SITE_URL) : null;
const httpsSite =
  !isDev &&
  siteUrl?.protocol === "https:" &&
  !["localhost", "127.0.0.1"].includes(siteUrl.hostname);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  poweredByHeader: false,
  images: {
    remotePatterns: storageHost
      ? [
          {
            protocol: "https",
            hostname: storageHost,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
  experimental: {
    // Room for a 4 MB image plus multipart overhead (the default is 1 MB).
    serverActions: { bodySizeLimit: "5mb" },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          isDev,
          storageHost,
          allowInlineScripts: true,
          httpsSite,
        }),
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
