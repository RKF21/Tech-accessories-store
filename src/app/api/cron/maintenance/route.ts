import { timingSafeEqual } from "node:crypto";
import { flushEmailOutbox } from "@/lib/email-outbox";
import { expirePendingOrders } from "@/lib/expire-pending-orders";

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (!secret || secret.length < 32 || !authorization?.startsWith("Bearer ")) {
    return false;
  }

  const supplied = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function handle(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [orders, emails] = await Promise.all([
      expirePendingOrders(100),
      flushEmailOutbox({ limit: 50 }),
    ]);
    return Response.json({ orders, emails });
  } catch {
    return Response.json({ error: "Maintenance failed." }, { status: 500 });
  }
}

// GET works with common hosting cron services; POST is convenient for local tests.
export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
