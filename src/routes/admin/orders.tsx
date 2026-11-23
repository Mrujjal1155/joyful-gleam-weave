import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { banKeys } from "@/lib/ban";
import {
  listAdminOrders,
  updateOrder,
  retryOrderFulfillment,
  syncOrderFromSupplier,
  manualDeliverOrder,
  listBans,
  setCustomerBan,
  type AdminOrder,
} from "@/lib/admin.functions";
import { AdminShell, AdminPanel, money } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { MessageCircle, RefreshCw, Search, Send } from "lucide-react";
import { whatsappLink } from "@/lib/phone";

/** Customer's WhatsApp number as a one-tap chat link. */
function WhatsAppContact({ phone, className = "" }: { phone: string | null; className?: string }) {
  if (!phone) return null;
  const href = whatsappLink(phone);
  const body = (
    <>
      <MessageCircle className="h-3.5 w-3.5" /> {phone}
    </>
  );
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1 text-xs font-medium text-success hover:underline ${className}`}
    >
      {body}
    </a>
  ) : (
    <span className={`inline-flex items-center gap-1 text-xs text-muted-foreground ${className}`}>{body}</span>
  );
}

export const Route = createFileRoute("/admin/orders")({
  head: () => ({
    meta: [
      { title: "Orders — Store Admin" },
      { name: "description", content: "Every customer order with payment status, delivery details and notes." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Orders — Store Admin" },
      { property: "og:description", content: "Track and manage customer orders." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OrdersPage,
});

const STATUSES = ["pending", "paid", "completed", "cancelled", "refunded"] as const;
type Status = (typeof STATUSES)[number];

function statusBadgeClass(status: string): string {
  switch (status) {
    case "completed":
      return "bg-success/15 text-success";
    case "pending":
      return "bg-warning/15 text-warning";
    case "paid":
      return "bg-primary/15 text-primary";
    case "cancelled":
    case "refunded":
    case "failed":
      return "bg-destructive/15 text-destructive";
    default:
      return "bg-muted text-muted-foreground";
  }
}

type OrderRow = AdminOrder;
function OrderProfit({ order }: { order: OrderRow }) {
  const profit = order.estimated_profit;
  const paid = order.status === "paid" || order.status === "completed";
  return (
    <span title={paid ? order.profit_estimated ? "Estimated from current product cost; excludes gateway fees. Historical purchase cost was not saved." : "Stored order total minus saved product cost; before gateway fees." : "No earned profit: payment not retained."}
      className={`whitespace-nowrap font-semibold tabular-nums ${profit == null || !paid ? "text-muted-foreground" : profit < 0 ? "text-destructive" : "text-success"}`}>
      {profit == null ? "—" : `${paid && order.profit_estimated ? "≈ " : ""}${money(profit)}`}
    </span>
  );
}
const s = (row: OrderRow, key: keyof AdminOrder) => {
  const v = row[key];
  return v == null ? "" : String(v);
};

function fmtTime(d: string) {
  const t = new Date(d);
  return Number.isNaN(t.getTime())
    ? "—"
    : t.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
}

/** Orders stuck in "pending" for over 30 minutes are shown as failed. */
const PENDING_TIMEOUT_MS = 30 * 60 * 1000;
function displayStatus(row: OrderRow): string {
  const status = s(row, "status");
  if (status !== "pending") return status;
  const created = Date.parse(s(row, "created_at"));
  if (Number.isNaN(created)) return status;
  return Date.now() - created > PENDING_TIMEOUT_MS ? "failed" : status;
}

function OrdersPage() {
  const qc = useQueryClient();
  const fetchOrders = useServerFn(listAdminOrders);
  const patch = useServerFn(updateOrder);
  const { data, isLoading } = useQuery({ queryKey: ["admin-orders"], queryFn: () => fetchOrders() });

  const [q, setQ] = useState("");
  const [open, setOpen] = useState<OrderRow | null>(null);
  const [confirmOrder, setConfirmOrder] = useState<OrderRow | null>(null);

  const rows = data ?? [];
  const fetchBans = useServerFn(listBans);
  const banFn = useServerFn(setCustomerBan);
  const { data: bans } = useQuery({ queryKey: ["admin-bans"], queryFn: () => fetchBans() });
  const banSet = useMemo(() => new Set((bans ?? []).map((b) => `${b.kind}:${b.value}`)), [bans]);
  const isBanned = (r: OrderRow) =>
    banKeys(s(r, "customer_email"), s(r, "customer_phone")).some((k) => banSet.has(`${k.kind}:${k.value}`));
  const toggleBan = async (r: OrderRow) => {
    const banned = !isBanned(r);
    const who = s(r, "customer_email") || s(r, "customer_phone");
    if (!window.confirm(banned ? `Ban ${who}? They will not be able to place orders.` : `Unban ${who}?`)) return;
    try {
      await banFn({ data: { email: s(r, "customer_email") || null, phone: s(r, "customer_phone") || null, banned } });
      toast.success(banned ? "Customer banned" : "Customer unbanned");
      qc.invalidateQueries({ queryKey: ["admin-bans"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };
  const banButton = (r: OrderRow) => (
    <button
      type="button"
      onClick={() => toggleBan(r)}
      className={`ml-1.5 rounded px-1.5 py-0.5 align-middle text-[10px] font-bold ${isBanned(r) ? "bg-destructive text-destructive-foreground" : "bg-destructive/10 text-destructive hover:bg-destructive/20"}`}
    >
      {isBanned(r) ? "Banned · Unban" : "Ban"}
    </button>
  );
  // Successful (paid/completed) orders per customer email → 1x, 2x, 3x…
  const orderCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const e = s(r, "customer_email").trim().toLowerCase();
      const st = s(r, "status");
      if (!e || (st !== "paid" && st !== "completed")) continue;
      m.set(e, (m.get(e) ?? 0) + 1);
    }
    return m;
  }, [rows]);
  const repeatBadge = (r: OrderRow) => {
    const n = orderCounts.get(s(r, "customer_email").trim().toLowerCase()) ?? 0;
    if (!n) return null;
    return (
      <span
        title={n > 1 ? "Repeat customer" : "First order"}
        className={`ml-1.5 inline-flex rounded-full px-1.5 py-0.5 align-middle text-[10px] font-bold ${n > 1 ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}
      >
        {n}x
      </span>
    );
  };
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((r) =>
      [s(r, "order_no"), s(r, "product_name"), s(r, "customer_email"), s(r, "customer_phone"), s(r, "status"), s(r, "txid")]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [q, rows]);

  async function setStatus(order: OrderRow, status: Status) {
    try {
      await patch({ data: { order_no: s(order, "order_no"), status } });
      toast.success(`Marked ${status}`);
      void qc.invalidateQueries({ queryKey: ["admin-orders"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update");
    }
  }

  return (
    <AdminShell title="Orders" subtitle="Customer orders, payments and delivery">
      <AdminPanel
        title={`${filtered.length} orders`}
        action={
          <label className="flex w-full items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-1.5 sm:w-auto">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search orders…"
              className="w-full min-w-0 bg-transparent text-sm outline-none sm:w-56"
            />
          </label>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading orders…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          <>
          <div className="grid gap-3 md:hidden">
            {filtered.map((r) => (
              <article key={s(r, "id")} className="rounded-lg border border-border/70 bg-background/60 p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold">{s(r, "order_no")}</p>
                    <p className="text-[11px] text-muted-foreground">{fmtTime(s(r, "created_at"))}</p>
                    <p className="mt-1 break-words text-sm font-medium">{s(r, "product_name")} ×{s(r, "quantity") || 1}</p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">{s(r, "customer_email") || "—"}{repeatBadge(r)}{banButton(r)}</p>
                    <WhatsAppContact phone={r.customer_phone} className="mt-1" />
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-xs capitalize ${statusBadgeClass(displayStatus(r))}`}>
                    {displayStatus(r)}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-border/60 pt-3">
                  <div>
                    <p className="font-semibold tabular-nums">{money(r.total)}</p>
                    <p className="mt-1 text-xs"><span className="text-muted-foreground">Profit: </span><OrderProfit order={r} /></p>
                    <p className="text-xs text-muted-foreground">{s(r, "payment_method") || "No payment method"}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setOpen(r)}>Details</Button>
                    {s(r, "status") === "pending" && <Button size="sm" variant="outline" onClick={() => setConfirmOrder(r)}>Mark paid</Button>}
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border/70 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Profit</th>
                  <th className="py-2 pr-3">Payment</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={s(r, "id")} className="border-b border-border/40">
                    <td className="py-2.5 pr-3">
                      <span className="block font-mono text-xs">{s(r, "order_no")}</span>
                      <span className="block whitespace-nowrap text-[11px] text-muted-foreground">{fmtTime(s(r, "created_at"))}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="block max-w-[220px] truncate">{s(r, "product_name")}</span>
                      <span className="text-xs text-muted-foreground">×{s(r, "quantity") || 1}</span>
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
                      <span className="block">{s(r, "customer_email") || "—"}{repeatBadge(r)}{banButton(r)}</span>
                      <WhatsAppContact phone={r.customer_phone} className="mt-0.5" />
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{money(r.total)}</td>
                    <td className="py-2.5 pr-3"><OrderProfit order={r} /></td>
                    <td className="py-2.5 pr-3 text-xs">{s(r, "payment_method") || "—"}</td>
                    <td className="py-2.5 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${statusBadgeClass(displayStatus(r))}`}>
                        {displayStatus(r)}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setOpen(r)}>
                          Details
                        </Button>
                        {s(r, "status") === "pending" && (
                          <Button size="sm" variant="outline" onClick={() => setConfirmOrder(r)}>
                            Mark paid
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </AdminPanel>

      {open && (
        <OrderDialog
          order={open}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            void qc.invalidateQueries({ queryKey: ["admin-orders"] });
          }}
        />
      )}

      <Dialog open={!!confirmOrder} onOpenChange={(o) => !o && setConfirmOrder(null)}>
        <DialogContent className="admin-theme sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Mark this order as paid?</DialogTitle>
            <DialogDescription>
              {confirmOrder ? (
                <>
                  Order <span className="font-mono">{s(confirmOrder, "order_no")}</span> will be marked paid.
                  {confirmOrder.customer_email ? (
                    <> A confirmation email will be sent to {confirmOrder.customer_email}.</>
                  ) : null}
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOrder(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const order = confirmOrder;
                setConfirmOrder(null);
                if (order) void setStatus(order, "paid");
              }}
            >
              Yes, mark paid
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}

function OrderDialog({
  order,
  onClose,
  onSaved,
}: {
  order: OrderRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const patch = useServerFn(updateOrder);
  const retry = useServerFn(retryOrderFulfillment);
  const syncFn = useServerFn(syncOrderFromSupplier);
  const [syncing, setSyncing] = useState(false);
  async function syncOrder() {
    setSyncing(true);
    try {
      const out = await syncFn({ data: { order_no: s(order, "order_no") } });
      if (out.ok) {
        toast.success(out.changed ? "Updated details pulled from the supplier" : "Already up to date with the supplier");
        onSaved();
      } else toast.error(out.error ?? "Supplier has no delivery for this order yet");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }
  const deliver = useServerFn(manualDeliverOrder);
  const [status, setStatus] = useState<Status>((s(order, "status") || "pending") as Status);
  const [notes, setNotes] = useState(s(order, "notes"));
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [sending, setSending] = useState(false);
  const [manual, setManual] = useState("");

  const delivered = order.delivered_content;

  async function retryApi() {
    setRetrying(true);
    try {
      const out = await retry({ data: { order_no: s(order, "order_no") } });
      if (out.ok) {
        toast.success("Delivered from the supplier API");
        onSaved();
      } else {
        toast.error(out.error ?? "Supplier could not deliver — try manual delivery");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Retry failed");
    } finally {
      setRetrying(false);
    }
  }

  async function sendManual() {
    if (!manual.trim()) {
      toast.error("Paste the credentials first");
      return;
    }
    setSending(true);
    try {
      const out = await deliver({ data: { order_no: s(order, "order_no"), content: manual, send_email: true } });
      toast.success(out.emailed ? "Delivered and emailed to the customer" : "Delivered (no customer email on file)");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not deliver");
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="admin-theme max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-mono text-base">{s(order, "order_no")}</DialogTitle>
          <DialogDescription>
            {s(order, "product_name")} · {money(order.total)} · {s(order, "payment_method") || "no method"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Customer" value={s(order, "customer_name") || "—"} />
            <Field label="Email" value={s(order, "customer_email") || "—"} />
            <div className="rounded-lg border border-border/60 bg-muted/30 p-2.5 sm:col-span-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">WhatsApp</p>
              {order.customer_phone ? (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm">{order.customer_phone}</span>
                  {whatsappLink(order.customer_phone) ? (
                    <Button asChild size="sm" variant="outline">
                      <a
                        href={`${whatsappLink(order.customer_phone)}?text=${encodeURIComponent(
                          `Hello! About your order ${s(order, "order_no")} (${s(order, "product_name")})`,
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle className="h-4 w-4" /> Message on WhatsApp
                      </a>
                    </Button>
                  ) : null}
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">Not provided</p>
              )}
            </div>
            <Field label="Transaction ID" value={s(order, "txid") || "—"} />
            <Field label="Supplier order" value={s(order, "qorix_order_id") || "—"} />
            <Field label={`${order.profit_estimated ? "Estimated" : "Saved"} product cost (all units)`} value={order.estimated_cost == null ? "Unavailable" : money(order.estimated_cost)} />
            <div className="rounded-lg border border-border/60 px-3 py-2">
              <p className="text-xs text-muted-foreground">Profit · before gateway fees</p>
              <OrderProfit order={order} />
              <p className="mt-1 text-xs text-muted-foreground">{order.profit_estimated ? "Current product cost; historical purchase cost was not saved." : "Purchase cost saved with this order."}</p>
            </div>
          </div>

          {delivered != null && (
            <div className="space-y-1.5">
              <Label>Delivered content</Label>
              <pre className="max-h-40 overflow-auto rounded-lg border border-border/60 bg-muted/40 p-3 text-xs">
                {delivered}
              </pre>
            </div>
          )}

          <div className="space-y-3 rounded-lg border border-border/60 p-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
              <div className="min-w-0">
                <p className="font-medium">Delivery</p>
                <p className="text-xs text-muted-foreground">
                  Retry API finishes a pending delivery. Retry order pulls the latest details from the supplier (e.g. after they deliver or change it manually).
                </p>
              </div>
              <Button className="w-full sm:w-auto" size="sm" variant="outline" disabled={retrying} onClick={() => void retryApi()}>
                <RefreshCw className={`mr-1.5 size-3.5 ${retrying ? "animate-spin" : ""}`} />
                {retrying ? "Retrying…" : "Retry API"}
              </Button>
              <Button className="w-full sm:w-auto" size="sm" variant="outline" disabled={syncing} onClick={() => void syncOrder()}>
                <RefreshCw className={`mr-1.5 size-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing…" : "Retry order"}
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="o-manual">Manual delivery content</Label>
              <Textarea
                id="o-manual"
                rows={5}
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                placeholder={"Email: user@example.com\nPassword: ••••••\nNote: do not change the password"}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                Sending marks the order completed, emails the customer and shows it on the tracking page.
              </p>
            </div>
            <Button className="w-full sm:w-auto" size="sm" disabled={sending} onClick={() => void sendManual()}>
              <Send className="mr-1.5 size-3.5" />
              {sending ? "Sending…" : "Deliver & email customer"}
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="o-status">Status</Label>
            <select
              id="o-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as Status)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="o-notes">Internal notes</Label>
            <Textarea id="o-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await patch({ data: { order_no: s(order, "order_no"), status, notes } });
                toast.success("Order updated");
                onSaved();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Could not update");
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? "Saving…" : "Save order"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="truncate">{value}</p>
    </div>
  );
}

