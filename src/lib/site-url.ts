const configuredSiteUrl = process.env.SITE_URL;
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1"]);

/**
 * The canonical origin used for metadata, the sitemap and robots.txt.
 * Production must use HTTPS; plain HTTP is accepted only for localhost so a
 * production build can still be tested on your own machine.
 */
export function getSiteUrl(): URL {
  if (configuredSiteUrl) {
    const url = new URL(configuredSiteUrl);

    if (
      process.env.NODE_ENV === "production" &&
      url.protocol !== "https:" &&
      !LOCAL_HOSTNAMES.has(url.hostname)
    ) {
      throw new Error("SITE_URL must use HTTPS in production.");
    }

    return new URL(url.origin);
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("SITE_URL must be configured before production SEO routes are used.");
  }

  return new URL("http://localhost:3000");
}
