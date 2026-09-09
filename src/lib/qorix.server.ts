/** Plain (non-RPC) QORIX reseller API helpers usable from any server code. */

type QorixResult = Record<string, unknown> & { ok?: boolean; error?: string };

export async function qorixFetch(path: string, init: RequestInit = {}): Promise<QorixResult> {
  const base = process.env["QORIX_API"] ?? "https://qorixlab.com/api/public/reseller/v1";
  const key = process.env["QORIX_KEY"];
  if (!key) return { ok: false, error: "QORIX_KEY is not configured on the server." };
  try {
    const res = await fetch(base + path, {
      ...init,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    return (await res.json()) as QorixResult;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
}

export type QorixOrder = {
  id: string;
  order_no: number;
  product_name: string;
  quantity: number;
  status: string;
  items?: string[];
};

export async function placeQorixOrder(input: {
  product_id: string;
  quantity: number;
  customer_name?: string | null;
  customer_email?: string | null;
}) {
  const out = await qorixFetch("/orders", {
    method: "POST",
    body: JSON.stringify({
      product_id: input.product_id,
      quantity: input.quantity,
      channel: "website",
      external_ref: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      customer_name: input.customer_name ?? null,
      customer_email: input.customer_email ?? null,
    }),
  });
  if (out.ok !== true) {
    return { ok: false as const, error: (out["error"] as string) ?? "Order failed", order: null };
  }
  return { ok: true as const, error: null, order: out["order"] as QorixOrder };
}
