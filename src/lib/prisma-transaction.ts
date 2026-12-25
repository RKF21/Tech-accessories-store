/**
 * PostgreSQL Serializable transactions can fail with Prisma P2034 when two
 * requests conflict. Retrying the whole transaction is the documented remedy.
 */
export async function withSerializableRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: unknown }).code
          : undefined;

      if (code !== "P2034" || attempt >= maxRetries) {
        throw error;
      }

      // Small bounded backoff reduces repeated collisions under contention.
      await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
    }
  }
}
