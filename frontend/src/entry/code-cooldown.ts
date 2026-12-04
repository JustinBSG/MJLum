export const RESEND_COOLDOWN_MS = 60_000;

/** Another email code waits 60 seconds. The first send is allowed. */
export function canResend(sentAt: number | null, now: number): boolean {
  if (sentAt === null) return true;
  return now - sentAt >= RESEND_COOLDOWN_MS;
}
