import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PackageSearch } from "lucide-react";

import { getOrderConfirmation } from "@/lib/store.functions";
import { StoreShell } from "@/components/StoreShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { productionUrlFor } from "@/lib/site-url";
import { useSiteContent } from "@/lib/use-site-content";
import { DeliveryPanel } from "@/components/DeliveryPanel";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/track")({
  validateSearch: (search: Record<string, unknown>): { order?: string } =>
    typeof search["order"] === "string" && search["order"] ? { order: search["order"] as string } : {},
  head: () => ({
    meta: [
      { title: "Track your order — Lovable Credit" },
      {
        name: "description",
        content: "Enter your order number and email to see your order status and delivered items.",
      },
      { property: "og:title", content: "Track your order — Lovable Credit" },
      { property: "og:description", content: "Check the status of a Lovable Credit order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/track") }],
  }),
  component: TrackPage,
});

function TrackPage() {
  const t = useT();
  const lookup = useServerFn(getOrderConfirmation);
  const { v } = useSiteContent();
  const whatsapp = v("site_whatsapp");
  const { order: orderParam } = Route.useSearch();
  const [orderNo, setOrderNo] = useState(orderParam ?? "");
  const [email, setEmail] = useState("");

  const m = useMutation({
    mutationFn: () => lookup({ data: { order_no: orderNo.trim(), email: email.trim() } }),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const order = (m.data as any)?.order ?? null;

  return (
    <StoreShell>
      <div className="mx-auto w-full max-w-2xl px-4 py-12">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <PackageSearch className="h-5 w-5 text-primary" /> {t("Track your order")}
            </CardTitle>
            <CardDescription>
              {t("Works for guest orders too — just use the order number and the email you ordered with.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (orderNo.trim() && email.trim()) m.mutate();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="order">{t("Order number")}</Label>
                <Input id="order" value={orderNo} onChange={(e) => setOrderNo(e.target.value)} placeholder="QX-XXXXXX" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">{t("Email")}</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" className="w-full" disabled={m.isPending}>
                  {m.isPending ? t("Checking…") : t("Check status")}
                </Button>
              </div>
            </form>

            {m.data && !m.data.ok ? (
              <p className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
                {t("We could not find that order. Check the order number and email and try again.")}
              </p>
            ) : null}

            {order ? (
              <div className="space-y-3 rounded-xl border border-border bg-secondary/40 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">{order.order_no}</span>
                  <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-bold uppercase text-primary">
                    {t(String(order.status))}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {t(order.product_name)} × {order.quantity} — ${Number(order.total).toFixed(2)}
                </p>
                <DeliveryPanel content={order.delivered_content} guideVideoUrl={order.guide_video_url} />
                <p className="text-xs text-muted-foreground">
                  {t("Have an account?")}{" "}
                  <Link to="/account" className="font-semibold text-primary">
                    {t("Open a support ticket")}
                  </Link>{" "}
                  {t("about this order.")}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
        <div className="mt-6 rounded-2xl border border-border bg-secondary/30 p-5 text-sm">
          <p className="font-bold">{t("Need help?")}</p>
          <p className="mt-1 text-muted-foreground">
            {t("Ordered as a guest? Message us on WhatsApp with your order number and we will sort it out. With an account you can also open a live support ticket.")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {whatsapp ? (
              <Button asChild size="sm">
                <a href={whatsapp} target="_blank" rel="noreferrer">
                  {t("Chat on WhatsApp")}
                </a>
              </Button>
            ) : null}
            <Button asChild size="sm" variant="secondary">
              <Link to="/account">{t("Support tickets")}</Link>
            </Button>
          </div>
        </div>
      </div>
    </StoreShell>
  );
}
