/** Retry back-off: 2, 4, 8, 16 minutes after attempts 1…4. */
export function isDueForRetry(
  attempts: number,
  lastAttempt: Date,
  now = new Date(),
): boolean {
  if (attempts === 0) return true;
  return now.getTime() - lastAttempt.getTime() >= 2 ** attempts * 60_000;
}
