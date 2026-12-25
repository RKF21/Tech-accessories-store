import type { Instrumentation } from "next";

/**
 * Logs every unhandled server error as one structured JSON line, which log
 * tools (Vercel Logs, Better Stack, Datadog) can search and alert on.
 * Only the error type, a trimmed message and the route are logged: never the
 * query string, headers, cookies or request body.
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  const err = error as { name?: string; message?: string; digest?: string };
  console.error(
    JSON.stringify({
      level: "error",
      event: "request_error",
      name: err.name ?? "Error",
      message: (err.message ?? "").slice(0, 200),
      digest: err.digest,
      method: request.method,
      path: request.path.split("?")[0],
      routePath: context.routePath,
      routeType: context.routeType,
    }),
  );
};
