import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LifeBuoy, Package } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { getSupportOrder } from "@/lib/support.functions";
import { AdminShell } from "@/components/AdminShell";
import { TicketChat } from "@/components/TicketChat";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/support")({
  head: () => ({ meta: [
    { title: "Support Tickets — Lovable Credit Admin" },
    { name: "description", content: "Manage customer support tickets and order enquiries for Lovable Credit." },
    { property: "og:title", content: "Support Tickets — Lovable Credit Admin" },
    { property: "og:description", content: "Customer support and order enquiries for Lovable Credit administrators." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: AdminSupportPage,
});

type Ticket = {
  id: string;
  subject: string;
  email: string;
  order_no: string | null;
  status: string;
  created_at: string;
};

function AdminSupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string>("");

  async function load() {
    const { data } = await supabase
      .from("support_tickets")
      .select("id, subject, email, order_no, status, created_at")
      .order("updated_at", { ascending: false });
    setTickets((data ?? []) as Ticket[]);
  }

  useEffect(() => {
    supabase.auth
      .getUser()
      .then(({ data }) => setUserId(data.user?.id ?? ""))
      .catch(() => {});
    void load();
    const channel = supabase
      .channel("admin-tickets")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const active = tickets.find((t) => t.id === activeId) ?? null;

  return (
    <AdminShell title="Support" subtitle="Live tickets from customers with an account.">
      <div className="grid gap-4 lg:grid-cols-[340px,1fr]">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <LifeBuoy className="h-4 w-4 text-primary" /> Tickets ({tickets.length})
            </CardTitle>
            <CardDescription>Guest orders are handled on WhatsApp instead.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {tickets.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tickets yet.</p>
            ) : (
              tickets.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveId(t.id)}
                  className={cn(
                    "w-full rounded-xl border p-3 text-left transition-colors",
                    activeId === t.id ? "border-primary bg-primary/10" : "border-border bg-secondary/30 hover:border-primary/50",
                  )}
                >
                  <p className="truncate text-sm font-semibold">{t.subject}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.email}
                    {t.order_no ? ` · ${t.order_no}` : ""}
                  </p>
                  <p className="text-[11px] uppercase text-primary">{t.status}</p>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {active ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-4">
              <div>
                <p className="font-bold">{active.subject}</p>
                <p className="text-xs text-muted-foreground">
                  {active.email}
                  {active.order_no ? ` · Order ${active.order_no}` : ""}
                </p>
              </div>
              <Button
                size="sm"
                variant={active.status === "closed" ? "secondary" : "default"}
                onClick={async () => {
                  await supabase
                    .from("support_tickets")
                    .update({ status: active.status === "closed" ? "open" : "closed" })
                    .eq("id", active.id);
                  void load();
                }}
              >
                {active.status === "closed" ? "Reopen ticket" : "Close ticket"}
              </Button>
            </div>
            {active.order_no ? <OrderDetails orderNo={active.order_no} /> : null}
            <TicketChat ticketId={active.id} userId={userId} sender="admin" />
          </div>
        ) : (
          <Card className="rounded-2xl">
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              Select a ticket to reply.
            </CardContent>
          </Card>
        )}
      </div>
    </AdminShell>
  );
}

function OrderDetails({ orderNo }: { orderNo: string }) {
  const fetchOrder = useServerFn(getSupportOrder);
  const { data, isLoading } = useQuery({
    queryKey: ["support-order", orderNo],
    queryFn: () => fetchOrder({ data: { order_no: orderNo } }),
  });

  return (
    <Card className="rounded-2xl">
      <CardHeader className="py-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Package className="h-4 w-4 text-primary" /> Order {orderNo}
        </CardTitle>
        <CardDescription>Details of the order this ticket is about.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {isLoading ? (
          <p className="text-muted-foreground">Loading order…</p>
        ) : !data ? (
          <p className="text-muted-foreground">Order not found.</p>
        ) : (
          <>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <Row label="Product" value={`${data.product_name} × ${data.quantity}`} />
              <Row label="Status" value={data.status} />
              <Row label="Total" value={`$${data.total.toFixed(2)}`} />
              <Row label="Discount" value={data.discount ? `-$${data.discount.toFixed(2)}${data.coupon_code ? ` (${data.coupon_code})` : ""}` : "—"} />
              <Row label="Payment" value={data.payment_method ?? "—"} />
              <Row label="TXID" value={data.txid ?? "—"} />
              <Row label="Customer" value={data.customer_email ?? data.customer_name ?? "—"} />
              <Row label="Placed" value={new Date(data.created_at).toLocaleString()} />
              <Row label="Paid at" value={data.paid_at ? new Date(data.paid_at).toLocaleString() : "—"} />
            </div>
            {data.notes ? <Row label="Notes" value={data.notes} /> : null}
            {data.delivered_content ? (
              <div className="space-y-1">
                <p className="text-xs uppercase text-muted-foreground">Delivered content</p>
                <pre className="max-h-40 overflow-auto rounded-xl bg-secondary/40 p-3 text-xs">{data.delivered_content}</pre>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs uppercase text-muted-foreground">{label}</p>
      <p className="break-words font-medium">{value}</p>
    </div>
  );
}
