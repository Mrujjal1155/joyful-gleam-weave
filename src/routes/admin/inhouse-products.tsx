import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Pencil, Plus, Search, PackagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { ProductImage } from "@/components/ProductImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listInhouseProducts, updateInhouseStatus } from "@/lib/inhouse.functions";
import type { InhouseProduct } from "@/lib/inhouse-product";
import { broadcastSiteUpdate } from "@/lib/site-refresh";

export const Route = createFileRoute("/admin/inhouse-products")({
  head: () => ({ meta: [
    { title: "In-house Products & Stock — Online Safety Tips BD Admin" },
    { name: "description", content: "Create your own digital products and manage unique account stock with automatic delivery." },
    { property: "og:title", content: "In-house Products & Stock — Online Safety Tips BD Admin" },
    { property: "og:description", content: "Manage in-house products, account stock and automatic order delivery." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: InhouseProductsPage,
});

function InhouseProductsPage() {
  const fetch = useServerFn(listInhouseProducts);
  const status = useServerFn(updateInhouseStatus);
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-inhouse-products"], queryFn: () => fetch(), refetchInterval: 15000 });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [updating, setUpdating] = useState<string | null>(null);
  const products = (data?.products ?? []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()) && (filter === "all" || (filter === "active" ? p.active : !p.active)));
  async function refresh() {
    await Promise.all([qc.invalidateQueries({ queryKey: ["admin-inhouse-products"] }), qc.invalidateQueries({ queryKey: ["storefront"] })]);
    broadcastSiteUpdate();
  }
  async function changeStatus(product: InhouseProduct, archive = false) {
    if (updating) return;
    if (archive && !window.confirm(`Remove ${product.name} from the catalogue? Stock and sales history will be preserved.`)) return;
    setUpdating(product.id);
    try { await status({ data: { id: product.id, active: !product.active, archive } }); await refresh(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not update product"); }
    finally { setUpdating(null); }
  }
  return <AdminShell title="Products & Stock" actions={<Button asChild><Link to="/admin/inhouse-products/new"><Plus className="mr-2 size-4" />Add product</Link></Button>}>
    <AdminPanel title="Catalogue" action={<div className="flex w-full flex-wrap gap-3"><div className="flex min-w-0 flex-1 items-center gap-2"><Search className="size-4 shrink-0 text-muted-foreground" /><Input aria-label="Search in-house products" placeholder="Search products…" value={search} onChange={(e) => setSearch(e.target.value)} /></div><Select value={filter} onValueChange={setFilter}><SelectTrigger className="w-36" aria-label="Product status filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All products</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent></Select></div>}>
      <p className="mb-4 text-xs text-muted-foreground">{products.length} products · In-house</p>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading products…</p> : error ? <p role="alert" className="text-sm text-destructive">{error.message}</p> : products.length === 0 ? <div className="py-12 text-center"><p className="text-muted-foreground">{search ? "No matching products" : "No in-house products yet"}</p></div> : <div className="divide-y divide-border">
        {products.map((p) => <article key={p.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center">
          <div className="flex min-w-0 items-center gap-3"><ProductImage src={p.image_url} alt={p.name} className="size-12 shrink-0 rounded-md border border-border" imgClassName="object-contain p-1" /><div className="min-w-0"><h2 className="break-words text-sm font-semibold">{p.name}</h2><span className="text-xs text-muted-foreground">In-house · Auto delivery</span></div></div>
          <div className="flex flex-wrap items-center gap-4 text-sm"><div><span className="font-semibold">{data?.bdtRate ? `৳${Math.round(Number(p.price_usd) * data.bdtRate).toLocaleString("en-US")}` : `$${Number(p.price_usd).toFixed(2)}`}</span>{p.old_price_usd != null && <span className="ml-2 text-xs text-muted-foreground line-through">৳{Math.round(p.old_price_usd * (data?.bdtRate ?? 0))}</span>}</div><span className="text-xs text-muted-foreground">Stock <strong className="text-foreground">{p.available_stock}</strong> · Sold {p.sold_count}</span><div className="flex items-center gap-2"><Switch aria-label={`Active ${p.name}`} checked={p.active} disabled={updating !== null} onCheckedChange={() => void changeStatus(p)} /><span className="text-xs">{p.active ? "On" : "Off"}</span></div></div>
          <div className="flex items-center gap-2"><Button size="sm" variant="outline" asChild><Link to="/admin/inhouse-products/$id/stock" params={{ id: p.id }}><PackagePlus className="mr-1.5 size-4" />Stock</Link></Button><Button size="icon" variant="ghost" asChild><Link to="/admin/inhouse-products/$id/edit" params={{ id: p.id }} aria-label={`Edit ${p.name}`}><Pencil className="size-4" /></Link></Button><Button size="icon" variant="ghost" aria-label={`Remove ${p.name}`} disabled={updating !== null} onClick={() => void changeStatus(p, true)}><Trash2 className="size-4" /></Button></div>
        </article>)}
      </div>}
    </AdminPanel>
  </AdminShell>;
}
