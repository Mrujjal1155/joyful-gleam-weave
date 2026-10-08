/**
 * Keeps critical work (payment settlement, supplier delivery) running even
 * when the caller disconnects. Cloudflare cancels a request's work as soon as
 * the client (EPS IPN, browser leaving the return page) hangs up, unless the
 * promise is registered with `ctx.waitUntil`. The Worker entry stores the
 * request's ctx here so any server module can call `keepAlive()`.
 */
import { AsyncLocalStorage } from "node:async_hooks";

type WorkerCtx = { waitUntil?: (p: Promise<unknown>) => void };

const KEY = Symbol.for("app.requestCtx");
const g = globalThis as unknown as Record<symbol, AsyncLocalStorage<WorkerCtx> | undefined>;

export function requestContext(): AsyncLocalStorage<WorkerCtx> {
  if (!g[KEY]) g[KEY] = new AsyncLocalStorage<WorkerCtx>();
  return g[KEY]!;
}

export function runWithWorkerCtx<T>(ctx: unknown, fn: () => T): T {
  const c = (ctx && typeof ctx === "object" ? ctx : {}) as WorkerCtx;
  return requestContext().run(c, fn);
}

/** Registers the promise with waitUntil (when available) and returns it unchanged. */
export function keepAlive<T>(p: Promise<T>): Promise<T> {
  try {
    const ctx = requestContext().getStore();
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p.catch(() => undefined));
  } catch {
    // no worker context (dev server) — nothing to do
  }
  return p;
}
