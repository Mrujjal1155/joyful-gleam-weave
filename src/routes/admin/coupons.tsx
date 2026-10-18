import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, RefreshCw, Trash2 } from "lucide-react";

import {
  listCoupons,
  saveCoupon,
  toggleCoupon,
  deleteCoupon,
  getAdminRates,
  listAdminProducts,
  type AdminCoupon,
} from "@/lib/admin.functions";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/admin/coupons")({
  head: () => ({
    meta: [
      { title: "Coupons — Store Admin" },
      { name: "description", content: "Create percent or fixed-amount discount codes for the storefront checkout." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Coupons — Store Admin" },
      { property: "og:description", content: "Generate and manage discount codes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CouponsPage,
});

type Draft = {
  id?: string;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: string;
  min_total: string;
  max_uses: string;
  product_id: string;
  note: string;
  expires_at: string;
  active: boolean;
};

const EMPTY: Draft = {
  code: "",
  discount_type: "percent",
  discount_value: "10",
  min_total: "0",
  max_uses: "",
  product_id: "",
  note: "",
  expires_at: "",
  active: true,
};

function randomCode(prefix = "SAVE") {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return `${prefix}-${out}`;
}

function CouponsPage() {
  const qc = useQueryClient();
  const fetchCoupons = useServerFn(listCoupons);
  const save = useServerFn(saveCoupon);
  const toggle = useServerFn(toggleCoupon);
  const remove = useServerFn(deleteCoupon);

  const { data, isLoading } = useQuery({ queryKey: ["admin-coupons"], queryFn: () => fetchCoupons() });
  const coupons = data?.coupons ?? [];
  const fetchRates = useServerFn(getAdminRates);
  const { data: rates } = useQuery({ queryKey: ["admin-rates"], queryFn: () => fetchRates() });
  const fetchProducts = useServerFn(listAdminProducts);
  const { data: productData } = useQuery({ queryKey: ["admin-products"], queryFn: () => fetchProducts() });
  const products = [...((productData?.products ?? []) as Array<{ id: string; name: string | null; api_name?: string | null; price?: number; selling_price?: number }>).map((p) => ({ ...p, name: String(p.name ?? p.api_name ?? p.id) }))].sort((a, b) =>
    String(a.name).localeCompare(String(b.name)),
  );
  const productName = (id: string | null) => products.find((p) => p.id === id)?.name;
  const bdtRate = Number(rates?.find((r) => String(r.code).toUpperCase() === "BDT")?.rate ?? 0);

  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [productSearch, setProductSearch] = useState("");
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const invalidate = () => void qc.invalidateQueries({ queryKey: ["admin-coupons"] });

  const saveMut = useMutation({
    mutationFn: () => {
      const value = Number(draft.discount_value);
      if (draft.code.trim().length < 3) throw new Error("Coupon code needs at least 3 characters.");
      if (!Number.isFinite(value) || value <= 0) throw new Error("Discount value must be greater than zero.");
      if (draft.discount_type === "percent" && value > 100) throw new Error("A percent discount cannot be above 100.");
      return save({
        data: {
          ...(draft.id ? { id: draft.id } : {}),
          code: draft.code.trim().toUpperCase(),
          discount_type: draft.discount_type,
          discount_value: value,
          min_total: Number(draft.min_total) || 0,
          max_uses: draft.max_uses.trim() ? Math.max(1, Math.floor(Number(draft.max_uses))) : null,
          product_id: draft.product_id.trim() || null,
          note: draft.note.trim() || null,
          active: draft.active,
          expires_at: draft.expires_at.trim() || null,
        },
      });
    },
    onSuccess: () => {
      toast.success(draft.id ? "Coupon updated" : "Coupon created");
      setDraft(EMPTY);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function onToggle(c: AdminCoupon) {
    try {
      await toggle({ data: { id: c.id, active: !c.active } });
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update the coupon");
    }
  }

  async function onDelete(c: AdminCoupon) {
    if (!confirm(`Delete coupon ${c.code}?`)) return;
    try {
      await remove({ data: { id: c.id } });
      toast.success("Coupon deleted");
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete the coupon");
    }
  }

  function edit(c: AdminCoupon) {
    setDraft({
      id: c.id,
      code: c.code,
      discount_type: c.discount_type === "fixed" ? "fixed" : "percent",
      discount_value: String(c.discount_value),
      min_total: String(c.min_total ?? 0),
      max_uses: c.max_uses == null ? "" : String(c.max_uses),
      product_id: c.product_id ?? "",
      note: c.note ?? "",
      expires_at: c.expires_at ? c.expires_at.slice(0, 10) : "",
      active: c.active,
    });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <AdminShell title="Coupons" subtitle="Generate discount codes for your customers">
      <AdminPanel title={draft.id ? `Edit coupon ${draft.code}` : "Create a coupon"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="c-code">Coupon code</Label>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Input
                id="c-code"
                value={draft.code}
                onChange={(e) => set("code", e.target.value.toUpperCase())}
                placeholder="SAVE-AB12CD"
              />
              <Button type="button" variant="outline" onClick={() => set("code", randomCode())}>
                <RefreshCw className="h-4 w-4" /> Generate
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Customers type this at checkout. Letters, numbers and dashes.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="c-type">Discount type</Label>
            <select
              id="c-type"
              value={draft.discount_type}
              onChange={(e) => set("discount_type", e.target.value === "fixed" ? "fixed" : "percent")}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="percent">Percent off (%)</option>
              <option value="fixed">Fixed amount off (USD)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="c-value">{draft.discount_type === "percent" ? "Percent off" : "Amount off (USD)"}</Label>
            <div className="relative">
              <Input
                id="c-value"
                type="number"
                min="0"
                step="0.01"
                value={draft.discount_value}
                onChange={(e) => set("discount_value", e.target.value)}
                className={draft.discount_type === "fixed" ? "pr-32" : undefined}
              />
              {draft.discount_type === "fixed" && bdtRate > 0 && Number(draft.discount_value) > 0 ? (
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-primary">
                  ≈ ৳{(Number(draft.discount_value) * bdtRate).toLocaleString("en-US", { maximumFractionDigits: 2 })}
                </span>
              ) : null}
            </div>
            {draft.discount_type === "fixed" && bdtRate > 0 ? (
              <p className="text-xs text-muted-foreground">1 USD = ৳{bdtRate}</p>
            ) : null}
            {draft.discount_type === "fixed" ? (
              <p className="text-xs text-muted-foreground">
                {draft.product_id
                  ? "Per piece: applies once for every piece ordered, because one product is selected."
                  : "Flat off the order total: taken once, regardless of quantity (no product selected)."}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="c-min">Minimum order (USD)</Label>
            <Input id="c-min" type="number" min="0" step="0.01" value={draft.min_total} onChange={(e) => set("min_total", e.target.value)} />
            <p className="text-xs text-muted-foreground">0 = no minimum.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="c-uses">Usage limit</Label>
            <Input id="c-uses" type="number" min="1" step="1" value={draft.max_uses} onChange={(e) => set("max_uses", e.target.value)} placeholder="Unlimited" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="c-expiry">Expires on</Label>
            <Input id="c-expiry" type="date" value={draft.expires_at} onChange={(e) => set("expires_at", e.target.value)} />
            <p className="text-xs text-muted-foreground">Leave empty for no expiry.</p>
          </div>

          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="c-product">Only for product</Label>
            <Input
              id="c-product"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Search products…"
            />
            <div className="max-h-60 overflow-y-auto rounded-md border border-input">
              <button
                type="button"
                onClick={() => set("product_id", "")}
                className={`block w-full px-3 py-2 text-left text-sm ${!draft.product_id ? "bg-primary/15 font-semibold text-primary" : "hover:bg-muted"}`}
              >
                Any product (all products)
              </button>
              {products
                .filter((p) => p.name.toLowerCase().includes(productSearch.trim().toLowerCase()))
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => set("product_id", p.id)}
                    className={`block w-full break-words border-t border-border/50 px-3 py-2 text-left text-sm ${draft.product_id === p.id ? "bg-primary/15 font-semibold text-primary" : "hover:bg-muted"}`}
                  >
                    {p.name}
                  </button>
                ))}
            </div>
            {draft.product_id ? (
              <p className="break-words text-xs font-semibold text-primary">Selected: {productName(draft.product_id) ?? draft.product_id}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Pick one product to make this coupon work only on it — a fixed discount then applies per piece. Leave "Any product" for all, where a fixed discount is a flat amount off the whole order.
            </p>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="c-note">Internal note</Label>
            <Input id="c-note" value={draft.note} onChange={(e) => set("note", e.target.value)} placeholder="e.g. Facebook campaign" />
          </div>

          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={draft.active} onChange={(e) => set("active", e.target.checked)} />
            Active (customers can use it)
          </label>

          <div className="grid gap-2 sm:col-span-2 sm:flex">
            <Button className="w-full sm:w-auto" onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
              <Plus className="h-4 w-4" /> {saveMut.isPending ? "Saving…" : draft.id ? "Save changes" : "Create coupon"}
            </Button>
            {draft.id ? (
              <Button className="w-full sm:w-auto" variant="outline" onClick={() => setDraft(EMPTY)}>
                Cancel
              </Button>
            ) : null}
          </div>
        </div>
      </AdminPanel>

      <AdminPanel title={`All coupons (${coupons.length})`}>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : coupons.length === 0 ? (
          <p className="text-sm text-muted-foreground">No coupons yet. Create your first code above.</p>
        ) : (
          <>
          <div className="grid gap-3 md:hidden">
            {coupons.map((c) => (
              <article key={c.id} className="rounded-lg border border-border/70 bg-background/60 p-3">
                <div className="flex items-start justify-between gap-3"><code className="break-all font-semibold">{c.code}</code><span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${c.active ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>{c.active ? "Active" : "Off"}</span></div>
                <p className="mt-2 text-lg font-semibold">{c.discount_type === "percent" ? `${c.discount_value}% off` : `$${Number(c.discount_value).toFixed(2)} off${c.product_id ? " per piece" : " (total)"}`}</p>
                <p className="mt-1 break-words text-xs text-muted-foreground">{Number(c.min_total) > 0 ? `Min $${Number(c.min_total).toFixed(2)}. ` : ""}{c.product_id ? `Only: ${productName(c.product_id) ?? c.product_id}. ` : ""}{c.expires_at ? `Expires ${new Date(c.expires_at).toLocaleDateString()}.` : "No expiry."}{c.note ? ` · ${c.note}` : ""}</p>
                <p className="mt-2 text-xs text-muted-foreground">Used {c.used_count}{c.max_uses != null ? ` / ${c.max_uses}` : ""}</p>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/60 pt-3"><Button size="sm" variant="outline" onClick={() => edit(c)}>Edit</Button><Button size="sm" variant="outline" onClick={() => void onToggle(c)}>{c.active ? "Turn off" : "Turn on"}</Button><Button size="sm" variant="destructive" onClick={() => void onDelete(c)}><Trash2 className="h-4 w-4" /></Button></div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="py-2">Code</th>
                  <th className="py-2">Discount</th>
                  <th className="py-2">Rules</th>
                  <th className="py-2">Used</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="border-t border-border/60">
                    <td className="py-3 font-mono font-semibold">{c.code}</td>
                    <td className="py-3">
                      {c.discount_type === "percent" ? `${c.discount_value}%` : `$${Number(c.discount_value).toFixed(2)}${c.product_id ? " / piece" : " (total)"}`}
                    </td>
                    <td className="py-3 text-xs text-muted-foreground">
                      {Number(c.min_total) > 0 ? `Min $${Number(c.min_total).toFixed(2)}. ` : ""}
                      {c.product_id ? `Only: ${productName(c.product_id) ?? c.product_id}. ` : ""}
                      {c.expires_at ? `Expires ${new Date(c.expires_at).toLocaleDateString()}.` : "No expiry."}
                      {c.note ? ` · ${c.note}` : ""}
                    </td>
                    <td className="py-3">
                      {c.used_count}
                      {c.max_uses != null ? ` / ${c.max_uses}` : ""}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-[11px] font-semibold ${
                          c.active ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {c.active ? "Active" : "Off"}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => edit(c)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void onToggle(c)}>
                          {c.active ? "Turn off" : "Turn on"}
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => void onDelete(c)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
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
    </AdminShell>
  );
}
