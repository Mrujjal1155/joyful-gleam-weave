import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import {
  listAdminProducts,
  saveProductOverride,
  resetProductOverride,
  saveBotSettings,
  saveProductOrder,
  syncCatalogue,
  type AdminProduct,
} from "@/lib/admin.functions";
import { listCurrencyRates } from "@/lib/currency.functions";
import { broadcastSiteUpdate } from "@/lib/site-refresh";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { ProductImage } from "@/components/ProductImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Eye, EyeOff, Pencil, RotateCcw, Search, ArrowUp, ArrowDown, ListOrdered, ExternalLink, RefreshCw } from "lucide-react";
import { OrderThemePreview } from "@/components/OrderThemePreview";

export const Route = createFileRoute("/admin/products")({
  head: () => ({
    meta: [
      { title: "Products — Store Admin" },
      { name: "description", content: "Edit names, images, prices and visibility for every product from the supplier API." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Products — Store Admin" },
      { property: "og:description", content: "Set your own prices on top of supplier products." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProductsPage,
});

function ProductsPage() {
  const qc = useQueryClient();
  const fetchProducts = useServerFn(listAdminProducts);
  const saveOverride = useServerFn(saveProductOverride);
  const resetOverride = useServerFn(resetProductOverride);
  const saveSettings = useServerFn(saveBotSettings);
  const saveOrder = useServerFn(saveProductOrder);
  const syncNow = useServerFn(syncCatalogue);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-products"],
    queryFn: () => fetchProducts(),
    // Keeps supplier prices, stock and new products flowing in automatically.
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
  const { data: rates } = useQuery({ queryKey: ["currency-rates"], queryFn: () => listCurrencyRates() });

  const bdtRate = Number(rates?.find((r) => r.code === "BDT")?.rate ?? 0) || 122;
  const bdt = (usd: number) => `৳${Math.round(usd * bdtRate).toLocaleString("en-US")}`;

  const [q, setQ] = useState("");
  /** Status filter: all, live (active) or hidden (inactive). */
  const [status, setStatus] = useState<"all" | "live" | "hidden">("all");
  const [margin, setMargin] = useState<string>("");
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  /** Serial numbers being edited before they are saved. */
  const [order, setOrder] = useState<Record<string, string>>({});
  const [savingOrder, setSavingOrder] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);

  const products = data?.products ?? [];

  const serialOf = (p: AdminProduct) =>
    order[p.id] !== undefined ? order[p.id]! : p.sort_order == null ? "" : String(p.sort_order);

  const sorted = useMemo(() => {
    const rank = (p: AdminProduct) => {
      const raw = Number(serialOf(p));
      return serialOf(p).trim() === "" || !Number.isFinite(raw) ? Number.POSITIVE_INFINITY : raw;
    };
    return [...products].sort((a, b) => rank(a) - rank(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, order]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    let list = sorted;
    if (status === "live") list = list.filter((p) => !p.hidden);
    else if (status === "hidden") list = list.filter((p) => p.hidden);
    if (term)
      list = list.filter(
        (p) =>
          (p.name ?? p.api_name).toLowerCase().includes(term) ||
          (p.category_name ?? "").toLowerCase().includes(term),
      );
    return list;
  }, [q, status, sorted]);

  const liveCount = useMemo(() => products.filter((p) => !p.hidden).length, [products]);
  const hiddenCount = products.length - liveCount;

  /** Move a product one place up or down and renumber the visible list. */
  function move(productId: string, delta: number) {
    const ids = filtered.map((p) => p.id);
    const from = ids.indexOf(productId);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    setOrder((prev) => {
      const next = { ...prev };
      ids.forEach((pid, i) => (next[pid] = String(i + 1)));
      return next;
    });
  }

  async function submitOrder() {
    setSavingOrder(true);
    try {
      const items = Object.entries(order).map(([product_id, raw]) => ({
        product_id,
        sort_order: raw.trim() === "" || !Number.isFinite(Number(raw)) ? null : Math.round(Number(raw)),
      }));
      if (!items.length) {
        toast.info("Nothing to save");
        return;
      }
      await saveOrder({ data: { items } });
      toast.success("Product order saved");
      setOrder({});
      void refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save order");
    } finally {
      setSavingOrder(false);
    }
  }

  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-products"] });

  /** Pull every product straight from the supplier API, bypassing all caches. */
  async function runSync() {
    setSyncing(true);
    try {
      const out = await syncNow();
      if (!out.ok) {
        toast.error(out.error ?? "Sync failed");
        return;
      }
      setLastSync(new Date(out.synced_at ?? Date.now()).toLocaleTimeString());
      await qc.invalidateQueries({ queryKey: ["admin-products"] });
      await qc.invalidateQueries({ queryKey: ["storefront"] });
      broadcastSiteUpdate();
      toast.success(
        `Synced ${out.total} products${out.stale ? ` · ${out.stale} no longer offered` : ""}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function saveMargin() {
    const value = Number(margin);
    if (!Number.isFinite(value) || value < 0) {
      toast.error("Enter a valid margin");
      return;
    }
    try {
      await saveSettings({ data: { values: { pricing_margin_percent: String(value) } } });
      toast.success("Margin saved");
      void refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    }
  }

  async function toggleHidden(p: AdminProduct) {
    try {
      await saveOverride({
        data: {
          product_id: p.id,
          name: p.name,
          description: p.description,
          image_url: p.image_url,
          price_usd: p.price_usd,
          badge: p.badge,
          hidden: !p.hidden,
          featured: p.featured,
          sort_order: p.sort_order,
          order_theme: p.order_theme === "wizard" ? "wizard" : "default",
        },
      });
      void refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    }
  }

  return (
    <AdminShell
      title="Products"
      subtitle="Supplier catalogue with your own names, images and prices"
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" size="sm" asChild><Link to="/admin/inhouse-products">In-house products</Link></Button>
          {lastSync ? (
            <span className="hidden text-xs text-muted-foreground sm:inline">Last sync: {lastSync}</span>
          ) : null}
          <Input
            className="w-20 shrink-0"
            placeholder={String(data?.margin ?? 50)}
            value={margin}
            onChange={(e) => setMargin(e.target.value)}
            aria-label="Global margin percent"
          />
          <Button variant="outline" size="sm" onClick={saveMargin}>
            Save margin %
          </Button>
          <Button variant="outline" size="sm" onClick={runSync} disabled={syncing}>
            <RefreshCw className={`mr-1 size-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing…" : "Sync catalogue"}
          </Button>
          <Button size="sm" onClick={submitOrder} disabled={savingOrder || !Object.keys(order).length}>
            <ListOrdered className="mr-1 size-4" />
            {savingOrder ? "Saving…" : "Save order"}
          </Button>
        </div>
      }
    >
      {(data?.products ?? []).some((p) => p.pending_review) ? (
        <div role="alert" className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          <p className="font-semibold">
            নতুন product supplier add করছে ({(data?.products ?? []).filter((p) => p.pending_review).length}টি)
          </p>
          <p className="mt-1">
            এগুলো এখন বন্ধ আছে: {(data?.products ?? []).filter((p) => p.pending_review).map((p) => p.api_name).join(", ")}। চেক করে চোখ (Show) আইকনে চাপ দিলে সাইটে live হবে।
          </p>
        </div>
      ) : null}
      <AdminPanel
        title={`${filtered.length} products`}
        action={
          <div className="flex w-full flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5">
              <StatusPill
                active={status === "all"}
                onClick={() => setStatus("all")}
                label={`All · ${products.length}`}
              />
              <StatusPill
                active={status === "live"}
                onClick={() => setStatus("live")}
                label={`Live · ${liveCount}`}
                tone="success"
              />
              <StatusPill
                active={status === "hidden"}
                onClick={() => setStatus("hidden")}
                label={`Hidden · ${hiddenCount}`}
                tone="destructive"
              />
            </div>
            <label className="flex w-full items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-1.5 sm:w-64">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search products…"
                className="w-full min-w-0 bg-transparent text-sm outline-none"
              />
            </label>
          </div>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading catalogue…</p>
        ) : (
          <>
          <div className="grid gap-3 md:hidden">
            {filtered.map((p) => (
              <article key={p.id} className="rounded-lg border border-border/70 bg-background/60 p-3">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
                  <ProductImage
                    src={p.image_url ?? p.api_image}
                    alt={p.name ?? p.api_name ?? "Product"}
                    className="size-12 shrink-0 rounded-md border border-border/60 bg-transparent"
                    imgClassName="object-contain p-1"
                  />
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold">{p.name ?? p.api_name}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{p.category_name ?? "—"} · {p.delivery_type}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold">${p.selling_price.toFixed(2)}</span>
                      <span className="text-muted-foreground">{bdt(p.selling_price)}</span>
                      <span className="text-muted-foreground">Stock {p.stock}</span>
                      <span className={p.hidden ? "rounded-full bg-destructive/15 px-2 py-0.5 text-destructive" : "rounded-full bg-success/15 px-2 py-0.5 text-success"}>
                        {p.pending_review ? "New · Pending" : p.hidden ? "Hidden" : "Live"}
                      </span>
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing(p)}>
                    <Pencil className="size-4" />
                  </Button>
                </div>
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-1 border-t border-border/60 pt-3">
                  <div className="flex min-w-0 items-center gap-1">
                    <Input
                      className="h-9 min-w-0"
                      inputMode="numeric"
                      aria-label={`Serial number for ${p.name ?? p.api_name}`}
                      placeholder="Serial"
                      value={serialOf(p)}
                      onChange={(e) => setOrder((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    />
                    <Button type="button" size="icon" variant="ghost" aria-label="Move up" onClick={() => move(p.id, -1)}><ArrowUp className="size-4" /></Button>
                    <Button type="button" size="icon" variant="ghost" aria-label="Move down" onClick={() => move(p.id, 1)}><ArrowDown className="size-4" /></Button>
                  </div>
                  <Button size="icon" variant="ghost" aria-label={p.hidden ? "Show product" : "Hide product"} onClick={() => void toggleHidden(p)}>
                    {p.hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                  </Button>
                  <Button size="icon" variant="ghost" aria-label="Reset to supplier data" onClick={async () => { await resetOverride({ data: { product_id: p.id } }); toast.success("Reset to supplier data"); void refresh(); }}>
                    <RotateCcw className="size-4" />
                  </Button>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border/70 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3">Serial</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Cost</th>
                  <th className="py-2 pr-3">Selling</th>
                  <th className="py-2 pr-3">Stock</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-border/40">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1">
                        <Input
                          className="w-16"
                          inputMode="numeric"
                          aria-label={`Serial number for ${p.name ?? p.api_name}`}
                          placeholder="—"
                          value={serialOf(p)}
                          onChange={(e) => setOrder((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        />
                        <div className="flex flex-col">
                          <button
                            type="button"
                            aria-label="Move up"
                            className="text-muted-foreground hover:text-foreground"
                            onClick={() => move(p.id, -1)}
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Move down"
                            className="text-muted-foreground hover:text-foreground"
                            onClick={() => move(p.id, 1)}
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-3">
                        <ProductImage
                          src={p.image_url ?? p.api_image}
                          alt={p.name ?? p.api_name ?? "Product"}
                          className="size-9 shrink-0 rounded-md border border-border/60 bg-transparent"
                          imgClassName="object-contain p-1"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.name ?? p.api_name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {p.category_name ?? "—"} · {p.delivery_type}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums text-muted-foreground">
                      ${p.api_price.toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums font-semibold">
                      ${p.selling_price.toFixed(2)}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {bdt(p.selling_price)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{p.stock}</td>
                    <td className="py-2.5 pr-3">
                      {p.hidden ? (
                        <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive">
                          Hidden
                        </span>
                      ) : (
                        <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">Live</span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing(p)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={p.hidden ? "Show product" : "Hide product"}
                          onClick={() => void toggleHidden(p)}
                        >
                          {p.hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Reset to supplier data"
                          onClick={async () => {
                            await resetOverride({ data: { product_id: p.id } });
                            toast.success("Reset to supplier data");
                            void refresh();
                          }}
                        >
                          <RotateCcw className="size-4" />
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

      {editing && (
        <EditDialog
          product={editing}
          bdtRate={bdtRate}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void refresh();
          }}
        />
      )}
    </AdminShell>
  );
}

function EditDialog({
  product,
  bdtRate,
  onClose,
  onSaved,
}: {
  product: AdminProduct;
  bdtRate: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const save = useServerFn(saveProductOverride);
  const [name, setName] = useState(product.name ?? "");
  const [description, setDescription] = useState(product.description ?? "");
  const [image, setImage] = useState(product.image_url ?? "");
  const [badge, setBadge] = useState(product.badge ?? "");
  const [priceBdt, setPriceBdt] = useState(
    product.price_usd != null ? String(Math.round(product.price_usd * bdtRate)) : "",
  );
  const [hidden, setHidden] = useState(product.hidden);
  const [featured, setFeatured] = useState(product.featured);
  const [serial, setSerial] = useState(product.sort_order == null ? "" : String(product.sort_order));
  const [orderTheme, setOrderTheme] = useState<"default" | "wizard">(
    product.order_theme === "wizard" ? "wizard" : "default",
  );
  const [guideVideo, setGuideVideo] = useState(product.guide_video_url ?? "");
  const [saving, setSaving] = useState(false);

  const usd = priceBdt.trim() === "" ? null : Math.round((Number(priceBdt) / bdtRate) * 100) / 100;

  async function submit() {
    if (priceBdt.trim() !== "" && (!Number.isFinite(Number(priceBdt)) || Number(priceBdt) < 0)) {
      toast.error("Enter a valid price");
      return;
    }
    setSaving(true);
    try {
      await save({
        data: {
          product_id: product.id,
          name: name || null,
          description: description || null,
          image_url: image || null,
          badge: badge || null,
          price_usd: usd,
          hidden,
          featured,
          sort_order: serial.trim() === "" || !Number.isFinite(Number(serial)) ? null : Math.round(Number(serial)),
          order_theme: orderTheme,
          guide_video_url: guideVideo.trim() || null,
        },
      });
      toast.success("Product saved");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="admin-theme max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{product.api_name}</DialogTitle>
          <DialogDescription>
            Supplier cost ${product.api_price.toFixed(2)} · leave a field empty to use supplier data.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Product name</Label>
            <Input id="p-name" value={name} placeholder={product.api_name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-desc">Description</Label>
            <Textarea
              id="p-desc"
              rows={4}
              value={description}
              placeholder={product.api_description ?? ""}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-img">Image URL</Label>
            <Input id="p-img" value={image} placeholder={product.api_image ?? ""} onChange={(e) => setImage(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="p-price">Price (BDT)</Label>
              <Input
                id="p-price"
                inputMode="decimal"
                value={priceBdt}
                placeholder={String(Math.round(product.selling_price * bdtRate))}
                onChange={(e) => setPriceBdt(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {usd == null ? "Empty = automatic margin price" : `≈ $${usd.toFixed(2)} USD`}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-serial">Display serial</Label>
              <Input
                id="p-serial"
                inputMode="numeric"
                value={serial}
                placeholder="e.g. 1"
                onChange={(e) => setSerial(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Lower number shows first. Empty = no fixed position.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-badge">Badge</Label>
              <Input id="p-badge" value={badge} placeholder="Featured / Hot" onChange={(e) => setBadge(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2.5 rounded-lg border border-border/60 px-3 py-3">
            <Label htmlFor="p-theme">Order theme</Label>
            <select
              id="p-theme"
              value={orderTheme}
              onChange={(e) => setOrderTheme(e.target.value as "default" | "wizard")}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="default">Default checkout (details → pay → confirm)</option>
              <option value="wizard">Step-by-step checkout (Bangla, one question per screen)</option>
            </select>
            <p className="text-xs text-muted-foreground">
              Only this product uses the selected flow. Payments, pricing and delivery stay the same.
            </p>
            <OrderThemePreview
              theme={orderTheme}
              name={name || product.api_name}
              image={image || product.api_image}
              priceLabel={`৳${Math.round(
                priceBdt.trim() === "" ? product.selling_price * bdtRate : Number(priceBdt) || 0,
              ).toLocaleString("en-US")}`}
            />
            <a
              href={`/checkout?id=${encodeURIComponent(product.id)}&qty=1&theme=${orderTheme}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open the real checkout preview
            </a>
          </div>
          <div className="space-y-1.5 rounded-lg border border-border/60 px-3 py-3">
            <Label htmlFor="p-guide">Setup guide video (YouTube link)</Label>
            <Input
              id="p-guide"
              value={guideVideo}
              placeholder="https://www.youtube.com/watch?v=…"
              onChange={(e) => setGuideVideo(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Shown as a “Setup guide video” button under the delivered credentials. Leave empty to hide it
              completely.
            </p>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2">
            <Label htmlFor="p-hidden">Hide from the store</Label>
            <Switch id="p-hidden" checked={hidden} onCheckedChange={setHidden} />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2">
            <Label htmlFor="p-featured">Show on the homepage</Label>
            <Switch id="p-featured" checked={featured} onCheckedChange={setFeatured} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Save product"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatusPill({
  active,
  onClick,
  label,
  tone,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  tone?: "success" | "destructive";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
        active
          ? tone === "success"
            ? "border-success bg-success text-success-foreground"
            : tone === "destructive"
              ? "border-destructive bg-destructive text-destructive-foreground"
              : "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}
