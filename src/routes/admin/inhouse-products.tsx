import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { Pencil, Plus, Search, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { ProductImage } from "@/components/ProductImage";
import { ImageUploadField } from "@/components/ImageUploadField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { listInhouseProducts, saveInhouseProduct } from "@/lib/inhouse.functions";
import { inhouseProductInput, type InhouseProduct } from "@/lib/inhouse-product";

export const Route = createFileRoute("/admin/inhouse-products")({
  head: () => ({ meta: [
    { title: "In-house Products — Online Safety Tips BD Admin" },
    { name: "description", content: "Manage your own product drafts, images, descriptions and sale prices." },
    { property: "og:title", content: "In-house Products — Online Safety Tips BD Admin" },
    { property: "og:description", content: "Manage in-house product drafts in your store." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: InhouseProductsPage,
});

function InhouseProductsPage() {
  const fetch = useServerFn(listInhouseProducts);
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-inhouse-products"], queryFn: () => fetch() });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<InhouseProduct | "new" | null>(null);
  const products = (data?.products ?? []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <AdminShell title="In-house products" actions={<Button onClick={() => setEditing("new")}><Plus className="mr-2 size-4" />Add product</Button>}>
    <AdminPanel title={`${products.length} products`} action={<div className="flex items-center gap-2"><Search className="size-4 text-muted-foreground" /><Input aria-label="Search in-house products" placeholder="Search products…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>}>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading products…</p> : error ? <p role="alert" className="text-sm text-destructive">{error.message}</p> : products.length === 0 ? <div className="py-12 text-center"><p className="text-muted-foreground">{search ? "No matching products" : "No in-house products yet"}</p></div> : <div className="divide-y divide-border">
        {products.map((p) => <article key={p.id} className="flex items-start gap-3 py-4">
          <ProductImage src={p.image_url} alt={p.name} className="size-14 shrink-0 rounded-md border border-border" imgClassName="object-contain p-1" />
          <div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold">{p.name}</h2><p className="mt-1 line-clamp-2 break-words text-xs text-muted-foreground">{p.description}</p><div className="mt-2 flex flex-wrap items-center gap-3"><span className="text-sm font-semibold">{data?.bdtRate ? `৳${Math.round(Number(p.price_usd) * data.bdtRate).toLocaleString("en-US")}` : `$${Number(p.price_usd).toFixed(2)}`}</span><span className="rounded border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">Draft</span></div></div>
          <Button size="icon" variant="ghost" aria-label={`Edit ${p.name}`} onClick={() => setEditing({ ...p, price_usd: Number(p.price_usd) })}><Pencil className="size-4" /></Button>
        </article>)}
      </div>}
    </AdminPanel>
    {editing && <ProductEditor product={editing === "new" ? null : editing} rate={data?.bdtRate ?? 0} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await qc.invalidateQueries({ queryKey: ["admin-inhouse-products"] }); }} />}
  </AdminShell>;
}

function ProductEditor({ product, rate, onClose, onSaved }: { product: InhouseProduct | null; rate: number; onClose: () => void; onSaved: () => Promise<void> }) {
  const save = useServerFn(saveInhouseProduct);
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [image, setImage] = useState(product?.image_url ?? "");
  const [price, setPrice] = useState(product ? String(Math.round(product.price_usd * rate)) : "");
  const [theme, setTheme] = useState<"default" | "wizard">(product?.order_theme === "wizard" ? "wizard" : "default");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    const parsed = inhouseProductInput.safeParse({ ...(product ? { id: product.id } : {}), name, description, image_url: image, price_bdt: Number(price), order_theme: theme });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the product details."); return; }
    lock.current = true; setSaving(true);
    try { await save({ data: parsed.data }); toast.success("Product draft saved"); await onSaved(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not save product"); }
    finally { lock.current = false; setSaving(false); }
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{product ? "Edit in-house product" : "Add in-house product"}</DialogTitle></DialogHeader>
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2"><Label htmlFor="inhouse-name">Product name</Label><Input id="inhouse-name" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="inhouse-description">Description</Label><Textarea id="inhouse-description" rows={5} maxLength={20000} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
      <div className="space-y-2"><Label>Product image</Label><ImageUploadField value={image} onChange={setImage} /></div>
      <div className="space-y-2"><Label htmlFor="inhouse-price">Sale price (BDT)</Label><Input id="inhouse-price" type="number" inputMode="decimal" min="0.01" step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} /></div>
      <div className="space-y-2"><Label>Checkout theme</Label><div className="flex gap-2"><Button type="button" variant={theme === "default" ? "default" : "outline"} aria-pressed={theme === "default"} onClick={() => setTheme("default")}>Standard</Button><Button type="button" variant={theme === "wizard" ? "default" : "outline"} aria-pressed={theme === "wizard"} onClick={() => setTheme("wizard")}>Step-by-step</Button></div></div>
      <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button><Button type="submit" disabled={saving || rate <= 0}>{saving && <Loader2 className="mr-2 size-4 animate-spin" />}{saving ? "Saving…" : "Save draft"}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}