import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LifeBuoy, LogOut, Plus, ReceiptText, Send, UserRound } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { listMyOrders } from "@/lib/account.functions";
import { StoreShell } from "@/components/StoreShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { productionUrlFor } from "@/lib/site-url";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/account")({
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

type Message = {
  id: string;
  sender: string;
  body: string;
  created_at: string;
};

function AccountPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"orders" | "support">("orders");

  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (!alive) return;
      if (error || !data.user) {
        void navigate({ to: "/auth" });
        return;
      }
      setUserId(data.user.id);
      setEmail(data.user.email ?? "");
      setReady(true);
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
      <StoreShell>
        <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-muted-foreground">Loading your account…</div>
      </StoreShell>
    );
  }

  return (
    <StoreShell>
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/15 text-primary">
              <UserRound className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold">My account</h1>
              <p className="text-sm text-muted-foreground">{email}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            onClick={async () => {
              await supabase.auth.signOut();
              void navigate({ to: "/" });
            }}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>

        <div className="flex gap-2">
          <Button variant={tab === "orders" ? "default" : "secondary"} size="sm" onClick={() => setTab("orders")}>
            <ReceiptText className="h-4 w-4" /> My orders
          </Button>
          <Button variant={tab === "support" ? "default" : "secondary"} size="sm" onClick={() => setTab("support")}>
            <LifeBuoy className="h-4 w-4" /> Support tickets
          </Button>
        </div>

        {tab === "orders" ? <MyOrders /> : <SupportPanel userId={userId} email={email} />}
      </div>
    </StoreShell>
  );
}

function MyOrders() {
  const fetchOrders = useServerFn(listMyOrders);
  const { data, isLoading } = useQuery({ queryKey: ["my-orders"], queryFn: () => fetchOrders() });
  const orders = data?.orders ?? [];

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle>My orders</CardTitle>
        <CardDescription>Every order placed with your account email.</CardDescription>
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
          orders.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/30 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{o.product_name} × {o.quantity}</p>
                <p className="text-xs text-muted-foreground">
                  {o.order_no} · {new Date(o.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-primary">${o.total.toFixed(2)}</span>
                <span className="rounded-full bg-primary/15 px-3 py-1 text-[11px] font-bold uppercase text-primary">
                  {o.status}
                </span>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function SupportPanel({ userId, email }: { userId: string; email: string }) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [subject, setSubject] = useState("");
  const [orderNo, setOrderNo] = useState("");
  const [body, setBody] = useState("");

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
            tickets.map((t) => (
              <button
                key={t.id}
                onClick={() => { setActiveId(t.id); setCreating(false); }}
                className={cn(
                  "w-full rounded-xl border p-3 text-left transition-colors",
                  activeId === t.id ? "border-primary bg-primary/10" : "border-border bg-secondary/30 hover:border-primary/50",
                )}
              >
                <p className="truncate text-sm font-semibold">{t.subject}</p>
                <p className="text-xs text-muted-foreground">
                  {t.order_no ? `${t.order_no} · ` : ""}
                  {t.status}
                </p>
              </button>
            ))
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
              <Label htmlFor="orderno">Order ID (optional)</Label>
              <Input id="orderno" value={orderNo} onChange={(e) => setOrderNo(e.target.value)} placeholder="QX-XXXXXX" />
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

export function TicketChat({
  ticketId,
  userId,
  sender,
}: {
  ticketId: string;
  userId: string;
  sender: "customer" | "admin";
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      const { data } = await supabase
        .from("support_messages")
        .select("id, sender, body, created_at")
        .eq("ticket_id", ticketId)
        .order("created_at", { ascending: true });
      if (alive) setMessages((data ?? []) as Message[]);
    }
    void load();
    const channel = supabase
      .channel(`ticket-${ticketId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_messages", filter: `ticket_id=eq.${ticketId}` },
        () => void load(),
      )
      .subscribe();
    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [ticketId]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function send() {
    const value = text.trim();
    if (!value) return;
    setText("");
    const { error } = await supabase
      .from("support_messages")
      .insert({ ticket_id: ticketId, user_id: userId, sender, body: value });
    if (error) {
      toast.error("Message could not be sent.");
      setText(value);
      return;
    }
    await supabase
      .from("support_tickets")
      .update({ status: sender === "admin" ? "answered" : "open" })
      .eq("id", ticketId);
  }

  return (
    <Card className="flex max-h-[70vh] flex-col rounded-2xl">
      <CardHeader className="border-b border-border/60 py-3">
        <CardTitle className="text-base">Live conversation</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 space-y-3 overflow-y-auto py-4">
        {messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">No messages yet.</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn("flex", m.sender === sender ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[80%] rounded-2xl px-4 py-2 text-sm",
                  m.sender === sender ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground",
                )}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className="mt-1 text-[10px] opacity-70">{new Date(m.created_at).toLocaleString()}</p>
              </div>
            </div>
          ))
        )}
        <div ref={bottom} />
      </CardContent>
      <div className="flex items-end gap-2 border-t border-border/60 p-3">
        <Textarea
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message…"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <Button onClick={() => void send()} size="icon" className="h-10 w-10 shrink-0">
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </Card>
  );
}
