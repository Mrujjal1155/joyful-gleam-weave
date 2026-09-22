/**
 * Tiny in-memory rate limiter for public endpoints.
 *
 * It is intentionally simple: a per-worker sliding window keyed by IP (or any
 * caller key). It cannot stop a distributed attack, but it stops the cheap
 * abuse cases — brute-forcing order lookups or hammering the AI translator.
 */
import { getRequestHeader } from "@tanstack/react-start/server";

type Bucket = { hits: number[] };
const buckets = new Map<string, Bucket>();

/** Best-effort caller IP from the incoming request headers. */
export function callerKey(prefix: string): string {
  let ip = "unknown";
  try {
    ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
      getRequestHeader("x-real-ip") ??
      "unknown";
  } catch {
    ip = "unknown";
  }
  return `${prefix}:${ip}`;
}

/**
 * Returns true when the call is allowed, false when the limit is exceeded.
 * `windowMs` defaults to one minute.
 */
export function allow(key: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);
  if (bucket.hits.length >= limit) {
    buckets.set(key, bucket);
    return false;
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);

  // Keep the map small on long-lived workers.
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) {
      if (b.hits.every((t) => now - t >= windowMs)) buckets.delete(k);
    }
  }
  return true;
}
