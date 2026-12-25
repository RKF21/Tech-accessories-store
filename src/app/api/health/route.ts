import { prisma } from "@/lib/prisma";

/**
 * Liveness/readiness probe for uptime monitors (UptimeRobot, Better Stack, ...).
 * It reports only whether the app can reach its database: no versions, no
 * configuration, nothing an attacker could learn from it.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" }, { headers });
  } catch {
    return Response.json({ status: "degraded" }, { status: 503, headers });
  }
}
