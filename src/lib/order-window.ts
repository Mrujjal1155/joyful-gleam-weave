/** Unpaid orders stay payable for 30 minutes, then they are marked failed. */
export const ORDER_WINDOW_MS = 30 * 60 * 1000;

/** Milliseconds left in the payment window (0 when expired). */
export function msLeft(createdAt: string | Date) {
  const started = new Date(createdAt).getTime();
  if (!Number.isFinite(started)) return 0;
  return Math.max(0, started + ORDER_WINDOW_MS - Date.now());
}

/** "12:05" style countdown for the remaining payment time. */
export function countdown(createdAt: string | Date) {
  const left = Math.floor(msLeft(createdAt) / 1000);
  const m = Math.floor(left / 60);
  const s = left % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** An order that is still awaiting payment inside its 30-minute window. */
export function isAwaitingPayment(status: string, createdAt: string | Date) {
  return status === "pending" && msLeft(createdAt) > 0;
}

/** An order that needs the customer's attention (unpaid or failed). */
export function needsAttention(status: string) {
  return status === "pending" || status === "failed" || status === "expired";
}
