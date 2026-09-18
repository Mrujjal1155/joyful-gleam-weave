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
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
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
