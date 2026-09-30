import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, ChevronDown, Clock, Plus, ReceiptText, Wallet } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { listMyOrders } from "@/lib/account.functions";
import { AccountShell } from "@/components/AccountShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TicketChat } from "@/components/TicketChat";
import { productionUrlFor } from "@/lib/site-url";
import { countdown, isAwaitingPayment, needsAttention } from "@/lib/order-window";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/account")({
  validateSearch: (search: Record<string, unknown>): { tab?: "support"; order?: string } => ({
    ...(search["tab"] === "support" ? { tab: "support" as const } : {}),
    ...(search["order"] ? { order: String(search["order"]) } : {}),
  }),
  head: () => ({
    meta: [
      { title: "My account — Lovable Credit" },
      { name: "description", content: "See your orders and chat with support in live tickets." },
      { property: "og:title", content: "My account — Lovable Credit" },
      { property: "og:description", content: "Your orders and live support tickets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/account") }],
  }),
  component: AccountPage,
});

type Ticket = {
  id: string;
  subject: string;
  order_no: string | null;
  status: string;
  created_at: string;
};

function AccountPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const search = Route.useSearch();
  const [tab, setTab] = useState<"orders" | "support">(search.tab === "support" ? "support" : "orders");

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (!alive) return;
        if (error || !data.user) {
          void navigate({ to: "/auth" });
          return;
        }
        setUserId(data.user.id);
        setEmail(data.user.email ?? "");
        setReady(true);
      })
      .catch(() => {
        if (alive) void navigate({ to: "/auth" });
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (!session) void navigate({ to: "/auth" });
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  if (!ready || !userId) {
    return (
      <AccountShell title="My account">
        <div className="py-16 text-center text-sm text-muted-foreground">Loading your account…</div>
      </AccountShell>
    );
  }

  return (
    <AccountShell
      title={tab === "orders" ? "My orders" : "Support tickets"}
      tab={tab}
      onTab={setTab}
      userEmail={email}
    >
      {tab === "orders" ? <MyOrders /> : <SupportPanel userId={userId} email={email} initialOrder={search.order} />}
    </AccountShell>
  );
}

function formatStatus(status: string) {
  return status.replace(/_/g, " ");
}

function formatMethod(method: string | null) {
  if (!method) return "—";
  return method.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatContent(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function Detail({ label, value, mono }: { label: string; value: string | null; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("truncate text-sm font-medium", mono && "font-mono text-xs")}>{value || "—"}</p>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: typeof ReceiptText;
  label: string;
  value: string | number;
  tone?: "default" | "success" | "warn";
}) {
  const toneCls = { default: "text-primary", success: "text-emerald-500", warn: "text-amber-500" }[tone];
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <Icon className={cn("h-4 w-4", toneCls)} />
      </div>
      <div className="mt-2 text-2xl font-semibold">{value}</div>
    </div>
  );
}

function MyOrders() {
  const fetchOrders = useServerFn(listMyOrders);
  const { data, isLoading } = useQuery({
    queryKey: ["my-orders"],
    queryFn: () => fetchOrders(),
    // Keeps the 30-minute payment countdown and the failed status up to date.
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  const orders = data?.orders ?? [];
  const [openId, setOpenId] = useState<string | null>(null);

  const totals = useMemo(() => {
    const paid = orders.filter((o) => o.status === "paid" || o.status === "completed" || o.status === "delivered");
    return {
      count: orders.length,
      spent: paid.reduce((s, o) => s + o.total, 0),
      completed: paid.length,
      pending: orders.filter((o) => o.status === "pending").length,
    };
  }, [orders]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard icon={ReceiptText} label="Total orders" value={totals.count} />
        <StatCard icon={CheckCircle2} label="Completed" value={totals.completed} tone="success" />
        <StatCard icon={Clock} label="Pending" value={totals.pending} tone="warn" />
        <StatCard icon={Wallet} label="Total spent" value={`$${totals.spent.toFixed(2)}`} />
      </div>

      <Card className="rounded-xl">
        <CardHeader>
          <CardTitle>Order history</CardTitle>
          <CardDescription>Every order placed with your account email — tap one to see full details.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : orders.length === 0 ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm text-muted-foreground">No orders yet.</p>
              <Button asChild size="sm">
                <Link to="/store">Browse products</Link>
              </Button>
            </div>
          ) : (
            orders.map((o) => {
              const open = openId === o.id;
              const delivered = formatContent(o.delivered_content);
              const canTrack = o.status !== "pending" && o.status !== "failed" && o.status !== "cancelled";
              return (
                <div key={o.id} className="rounded-xl border border-border bg-secondary/30">
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : o.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">
                        {o.product_name} × {o.quantity}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {o.order_no} · {new Date(o.created_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-primary">${o.total.toFixed(2)}</span>
                      {needsAttention(o.status) ? (
                        <span className="relative flex h-2.5 w-2.5" aria-label="Needs attention">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive opacity-75" />
                          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-destructive" />
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          "rounded-full px-3 py-1 text-[11px] font-bold uppercase",
                          needsAttention(o.status)
                            ? "bg-destructive/15 text-destructive"
                            : "bg-primary/15 text-primary",
                        )}
                      >
                        {isAwaitingPayment(o.status, o.created_at)
                          ? `Pay in ${countdown(o.created_at)}`
                          : formatStatus(o.status)}
                      </span>
                      <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                    </div>
                  </button>

                  {open && (
                    <div className="space-y-4 border-t border-border p-4">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        <Detail label="Order ID" value={o.order_no} mono />
                        <Detail label="Product" value={o.product_name} />
                        <Detail label="Quantity" value={String(o.quantity)} />
                        <Detail label="Unit price" value={`$${o.unit_price.toFixed(2)}`} />
                        <Detail label="Discount" value={o.discount > 0 ? `-$${o.discount.toFixed(2)}` : "—"} />
                        <Detail label="Coupon" value={o.coupon_code} mono />
                        <Detail label="Total" value={`$${o.total.toFixed(2)}`} />
                        <Detail label="Status" value={formatStatus(o.status)} />
                        <Detail label="Payment method" value={formatMethod(o.payment_method)} />
                        <Detail label="Transaction ID" value={o.txid} mono />
                        <Detail label="Ordered at" value={new Date(o.created_at).toLocaleString()} />
                        <Detail label="Paid at" value={o.paid_at ? new Date(o.paid_at).toLocaleString() : null} />
                        <Detail label="Name" value={o.customer_name} />
                        <Detail label="Email" value={o.customer_email} />
                      </div>
                      {o.notes && (
                        <div className="rounded-lg border border-border bg-background/60 p-3">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Notes</p>
                          <p className="whitespace-pre-wrap text-sm">{o.notes}</p>
                        </div>
                      )}
                      {delivered && (
                        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-primary">Delivered content</p>
                          <pre className="mt-1 whitespace-pre-wrap break-all font-mono text-xs">{delivered}</pre>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="secondary" size="sm">
                          <Link to="/track" search={{ order: o.order_no }}>Track order</Link>
                        </Button>
                        {canTrack && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              void navigator.clipboard?.writeText(o.order_no);
                              toast.success("Order ID copied");
                            }}
                          >
                            Copy order ID
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SupportPanel({ userId, email, initialOrder }: { userId: string; email: string; initialOrder?: string | undefined }) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [creating, setCreating] = useState(Boolean(initialOrder));
  const [subject, setSubject] = useState(initialOrder ? `Problem with order #${initialOrder}` : "");
  const [orderNo, setOrderNo] = useState(initialOrder ?? "");
  const [body, setBody] = useState("");
  const fetchOrders = useServerFn(listMyOrders);
  const { data: ordersData } = useQuery({
    queryKey: ["my-orders"],
    queryFn: () => fetchOrders(),
    refetchInterval: 30_000,
  });
  const myOrders = ordersData?.orders ?? [];

  async function loadTickets() {
    const { data } = await supabase
      .from("support_tickets")
      .select("id, subject, order_no, status, created_at")
      .order("created_at", { ascending: false });
    setTickets((data ?? []) as Ticket[]);
  }

  useEffect(() => {
    void loadTickets();
    const channel = supabase
      .channel("my-tickets")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, () => void loadTickets())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  async function createTicket() {
    if (!subject.trim() || !body.trim()) {
      toast.error("Add a subject and describe the problem.");
      return;
    }
    const { data, error } = await supabase
      .from("support_tickets")
      .insert({ user_id: userId, email, subject: subject.trim(), order_no: orderNo.trim() || null })
      .select("id")
      .single();
    if (error || !data) {
      toast.error("Could not open the ticket. Please try again.");
      return;
    }
    await supabase.from("support_messages").insert({ ticket_id: data.id, user_id: userId, sender: "customer", body: body.trim() });
    setSubject("");
    setOrderNo("");
    setBody("");
    setCreating(false);
    setActiveId(data.id);
    void loadTickets();
    toast.success("Ticket opened — support will reply here.");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px,1fr]">
      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Tickets</CardTitle>
          <Button size="sm" onClick={() => { setCreating(true); setActiveId(null); }}>
            <Plus className="h-4 w-4" /> New
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {tickets.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tickets yet.</p>
          ) : (
            tickets.map((t) => {
              const linked = myOrders.find((o) => o.order_no === t.order_no);
              const alert = !!linked && needsAttention(linked.status);
              return (
                <button
                  key={t.id}
                  onClick={() => { setActiveId(t.id); setCreating(false); }}
                  className={cn(
                    "w-full rounded-xl border p-3 text-left transition-colors",
                    activeId === t.id ? "border-primary bg-primary/10" : "border-border bg-secondary/30 hover:border-primary/50",
                    alert && "border-destructive/60",
                  )}
                >
                  <p className="flex items-center gap-2 truncate text-sm font-semibold">
                    {alert ? <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-destructive" /> : null}
                    <span className="truncate">{t.subject}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t.order_no ? `${t.order_no} · ` : ""}
                    {t.status}
                    {linked && needsAttention(linked.status)
                      ? ` · ${isAwaitingPayment(linked.status, linked.created_at) ? `unpaid ${countdown(linked.created_at)}` : "payment failed"}`
                      : ""}
                  </p>
                </button>
              );
            })
          )}
        </CardContent>
      </Card>

      {creating ? (
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">New support ticket</CardTitle>
            <CardDescription>Include your order number so support can find the order quickly.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="subject">Subject</Label>
              <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Order not delivered" />
            </div>
            <div className="space-y-1.5">
              <Label>Which order is this about?</Label>
              {myOrders.length === 0 ? (
                <p className="rounded-xl border border-border bg-secondary/30 p-3 text-xs text-muted-foreground">
                  No orders found on your account yet.
                </p>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {myOrders.map((o) => (
                    <button
                      type="button"
                      key={o.id}
                      onClick={() => setOrderNo(orderNo === o.order_no ? "" : o.order_no)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors",
                        orderNo === o.order_no
                          ? "border-primary bg-primary/10"
                          : "border-border bg-secondary/30 hover:border-primary/50",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">
                          {o.product_name} × {o.quantity}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {o.order_no} · {new Date(o.created_at).toLocaleDateString()}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-bold uppercase text-primary">
                        {o.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Optional — pick the order you need help with, or leave it unselected.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="body">Message</Label>
              <Textarea id="body" rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Describe what happened…" />
            </div>
            <div className="flex gap-2">
              <Button onClick={createTicket}>Open ticket</Button>
              <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      ) : activeId ? (
        <TicketChat ticketId={activeId} userId={userId} sender="customer" />
      ) : (
        <Card className="rounded-2xl">
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Select a ticket, or open a new one to chat live with support.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
