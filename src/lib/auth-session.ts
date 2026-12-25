import "server-only";

import { headers } from "next/headers";
import { connection } from "next/server";
import { auth } from "@/lib/auth";

export async function getCurrentSession() {
  // Reading a session is request-time work (it uses time and randomness), so
  // say so explicitly; Next.js then never tries to prerender it.
  await connection();
  return auth.api.getSession({
    headers: await headers(),
  });
}
