import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { CheckCircle2, Copy, LifeBuoy } from "lucide-react";
import { getOrderConfirmation } from "@/lib/store.functions";
import { StoreShell } from "@/components/StoreShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { usePrefs } from "@/lib/prefs";
import { toast } from "sonner";
import { DeliveryPanel } from "@/components/DeliveryPanel";
import { metaEvent } from "@/components/MetaPixel";
import { countdown, isAwaitingPayment, needsAttention } from "@/lib/order-window";

export const Route = createFileRoute("/order/confirmation")({
  validateSearch: (search: Record<string, unknown>): { order: string; email: string } => ({
    order: search["order"] ? String(search["order"]) : "",
    email: search["email"] ? String(search["email"]) : "",
  }),
  head: () => ({
    meta: [
      { title: "Order confirmation — Lovable Credit" },
      { name: "description", content: "Your order summary with product details, converted total, payment reference and wallet balance." },
      { property: "og:title", content: "Order confirmation — Lovable Credit" },
      { property: "og:description", content: "Order summary, total amount and wallet update." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ConfirmationPage,
});

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/60 py-2 last:border-0">
      <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words text-right text-sm font-medium">{value}</span>
    </div>
  );
}

function ConfirmationPage() {
  const { order: orderNo, email } = Route.useSearch();
  const fetchOrder = useServerFn(getOrderConfirmation);
  const { money, usd, currency, rate } = usePrefs();

  const { data, isLoading, error } = useQuery({
    queryKey: ["order-confirmation", orderNo, email],
    queryFn: () => fetchOrder({ data: { order_no: orderNo, email } }),
    enabled: Boolean(orderNo && email),
    retry: false,
    // Paid-but-not-delivered orders are checked every 2s so delivery shows
    // instantly; otherwise keep the 30-minute payment window current.
    refetchInterval: (query) => {
      const ord = (query.state.data as any)?.order;
      if (ord && String(ord.status) === "paid" && !ord.delivered_content) return 2_000;
      return 15_000;
    },
  });

  const o = data?.order as any;

  // Meta Purchase event: fire once when a completed/paid order is confirmed.
  const purchaseTracked = useRef(false);
  useEffect(() => {
    if (!o || purchaseTracked.current) return;
    const successStatus = ["completed", "paid", "success"].includes(String(o.status).toLowerCase());
    if (!successStatus) return;
    purchaseTracked.current = true;
    metaEvent("Purchase", {
      content_ids: [o.product_id ?? o.id ?? o.order_no],
      content_name: o.product_name,
      content_type: "product",
      value: Number(o.total ?? 0),
      currency: "USD",
      num_items: Number(o.quantity ?? 1),
      order_number: o.order_no,
    });
  }, [o?.order_no]);

  return (
    <StoreShell>
      <section className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        {!orderNo || !email ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Missing order details.{" "}
              <Link to="/store" className="text-primary">
                Track your order
              </Link>
            </CardContent>
          </Card>
        ) : isLoading ? (
          <p className="text-center text-sm text-muted-foreground">Loading your order…</p>
        ) : error || !o ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              We could not find this order. Please use the tracking page.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
              <h1 className="mt-4 break-words text-2xl font-semibold sm:text-3xl">Order #{o.order_no} confirmed</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                A receipt was emailed to <strong>{email}</strong>. Delivery appears here and on the tracking page once the
                payment is verified.
              </p>
            </div>

            {o.delivered_content || o.guide_video_url ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Delivery</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <DeliveryPanel content={o.delivered_content} guideVideoUrl={o.guide_video_url} />
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">Order details</CardTitle>
                <Badge
                  variant={needsAttention(String(o.status)) ? "destructive" : "secondary"}
                  className="uppercase"
                >
                  {isAwaitingPayment(String(o.status), String(o.created_at))
                    ? `Pay in ${countdown(String(o.created_at))}`
                    : o.status}
                </Badge>
              </CardHeader>
              <CardContent className="pt-0">
                <Row label="Product" value={o.product_name} />
                <Row label="Quantity" value={o.quantity} />
                <Row label="Unit price" value={`${money(o.unit_price)} · ${usd(o.unit_price)}`} />
                {Number(o.discount) > 0 && <Row label="Discount" value={`− ${money(o.discount)}`} />}
                <Row
                  label="Delivery"
                  value={
                    o.qorix_order_id
                      ? "Instant delivery"
                      : o.fulfil_status === "failed" || (o.status === "completed" && o.delivered_content != null)
                        ? "Manual delivery"
                        : "Instant delivery"
                  }
                />
                <Row label="Payment method" value={o.payment_method ?? "—"} />
                <Row
                  label="Transaction ID"
                  value={
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-primary"
                      onClick={() => {
                        void navigator.clipboard.writeText(String(o.txid ?? ""));
                        toast.success("Copied");
                      }}
                    >
                      <span className="max-w-[180px] truncate">{o.txid ?? "—"}</span>
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  }
                />
                <Row label="Placed" value={new Date(o.created_at).toLocaleString()} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Amount &amp; currency</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <Row label="Display currency" value={currency} />
                <Row label="Conversion rate" value={`1 USD = ${Number(rate).toLocaleString()} ${currency}`} />
                <Row
                  label="Total paid"
                  value={<span className="text-lg font-semibold text-primary">{money(o.total)}</span>}
                />
                <Row label="Total in USD" value={usd(o.total)} />
              </CardContent>
            </Card>

            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="flex flex-col items-center gap-3 py-5 text-center sm:flex-row sm:justify-between sm:text-left">
                <div className="flex items-center gap-3">
                  <LifeBuoy className="h-8 w-8 shrink-0 text-primary" />
                  <div>
                    <p className="font-semibold">Having a problem with this order?</p>
                    <p className="text-sm text-muted-foreground">Open a support ticket and our team will help you quickly.</p>
                  </div>
                </div>
                <Button asChild className="w-full sm:w-auto">
                  <Link to="/account" search={{ tab: "support", order: o.order_no }}>
                    <LifeBuoy className="mr-2 h-4 w-4" /> Open support ticket
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <div className="flex justify-center gap-3">
              <Button asChild variant="outline">
                <Link to="/store">Keep shopping</Link>
              </Button>
            </div>
          </div>
        )}
      </section>
    </StoreShell>
  );
}
