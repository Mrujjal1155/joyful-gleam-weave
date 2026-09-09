import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { getProduct, placeOrder, MARGIN } from "@/lib/qorix.functions";

export const Route = createFileRoute("/product/$id")({
  head: () => ({
    meta: [
      { title: "Product — QORIX Store" },
      {
        name: "description",
        content: "Product details, live stock and instant checkout for digital subscriptions.",
      },
      { property: "og:title", content: "Product — QORIX Store" },
      {
        property: "og:description",
        content: "Product details, live stock and instant checkout for digital subscriptions.",
      },
      { property: "og:type", content: "product" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProductPage,
});

function ProductPage() {
  const { id } = Route.useParams();
  const fetchProduct = useServerFn(getProduct);
  const buy = useServerFn(placeOrder);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const { data, isPending } = useQuery({
    queryKey: ["product", id],
    queryFn: () => fetchProduct({ data: { id } }),
  });

  const order = useMutation({
    mutationFn: () =>
      buy({
        data: {
          product_id: id,
          quantity: 1,
          ...(name ? { customer_name: name } : {}),
          ...(email ? { customer_email: email } : {}),
        },
      }),
  });

  const p = data?.product;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
        ← Back to store
      </Link>

      {isPending && <p className="mt-8 text-muted-foreground">Loading…</p>}
      {!isPending && !p && (
        <p className="mt-8 text-muted-foreground">
          This product is not available. {data?.error}
        </p>
      )}

      {p && (
        <div className="mt-6 grid gap-8 md:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {p.image_url ? (
              <img src={p.image_url} alt={p.name} className="h-64 w-full object-cover" />
            ) : (
              <div className="h-64 w-full bg-secondary" />
            )}
          </div>

          <div>
            <h1 className="text-2xl font-bold">{p.name}</h1>
            <p className="mt-2 text-muted-foreground">{p.description}</p>
            <p className="mt-4 text-3xl font-bold text-primary">
              ${(p.price * MARGIN).toFixed(2)}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {p.in_stock ? `In stock (${p.stock})` : "Out of stock"} ·{" "}
              {p.instant ? "Instant delivery" : "Manual delivery"}
            </p>

            <div className="mt-6 space-y-3">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name (optional)"
                className="w-full rounded-lg border border-input bg-card px-4 py-2.5 text-sm outline-none focus:border-primary"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your email (optional)"
                type="email"
                className="w-full rounded-lg border border-input bg-card px-4 py-2.5 text-sm outline-none focus:border-primary"
              />
              <button
                disabled={!p.in_stock || order.isPending}
                onClick={() => order.mutate()}
                className="w-full rounded-lg bg-primary px-4 py-3 font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {order.isPending ? "Processing…" : "Confirm order"}
              </button>
            </div>

            {order.data && !order.data.ok && (
              <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                {order.data.error}
              </div>
            )}

            {order.data?.ok && order.data.order && (
              <div className="mt-4 rounded-lg border border-primary/40 bg-primary/10 p-4 text-sm">
                <p className="font-medium">
                  Order #{order.data.order.order_no} — {order.data.order.status}
                </p>
                {order.data.order.status === "completed" ? (
                  <pre className="mt-2 whitespace-pre-wrap break-all rounded bg-background p-3 text-xs">
                    {(order.data.order.items ?? []).join("\n")}
                  </pre>
                ) : (
                  <p className="mt-2 text-muted-foreground">
                    Delivery is being prepared. We will send the details shortly.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
