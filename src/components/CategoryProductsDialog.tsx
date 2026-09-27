import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { AdminCategory, AdminCategoryProduct } from "@/lib/admin.functions";

export function CategoryProductsDialog({
  category,
  products,
  initial,
  categoryNames,
  saving,
  onClose,
  onSave,
  onReset,
}: {
  category: AdminCategory | null;
  products: AdminCategoryProduct[];
  initial: string[];
  categoryNames: Map<string, string>;
  saving: boolean;
  onClose: () => void;
  onSave: (ids: string[]) => void;
  onReset: () => void;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [onlySelected, setOnlySelected] = useState(false);

  useEffect(() => {
    setPicked(new Set(initial));
    setQ("");
    setOnlySelected(false);
  }, [category?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products
      .filter((p) => (!onlySelected || picked.has(p.id)) && (!term || p.name.toLowerCase().includes(term)))
      .sort((a, b) => Number(picked.has(b.id)) - Number(picked.has(a.id)) || a.name.localeCompare(b.name));
    // picked intentionally excluded from sort deps to avoid rows jumping while ticking
  }, [q, products, onlySelected]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allVisibleOn = list.length > 0 && list.every((p) => picked.has(p.id));
  const toggleVisible = () =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const p of list) allVisibleOn ? next.delete(p.id) : next.add(p.id);
      return next;
    });

  return (
    <Dialog open={!!category} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle>Manage products — {category?.name}</DialogTitle>
          <DialogDescription>
            Tick the supplier products that should appear in this category, then save.
          </DialogDescription>
        </DialogHeader>

        <label className="flex items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-2">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search all supplier products…"
            className="w-full min-w-0 bg-transparent text-sm outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{picked.size} selected</span>
          <Button size="sm" variant="outline" onClick={toggleVisible} disabled={!list.length}>
            {allVisibleOn ? "Untick shown" : "Tick all shown"}
          </Button>
          <Button size="sm" variant={onlySelected ? "default" : "outline"} onClick={() => setOnlySelected((v) => !v)}>
            Selected only
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-border/60">
          {list.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No products found.</p>
          ) : (
            list.map((p) => (
              <label
                key={p.id}
                className="flex cursor-pointer items-center gap-3 border-b border-border/40 px-3 py-2 last:border-0 hover:bg-muted/40"
              >
                <Checkbox checked={picked.has(p.id)} onCheckedChange={() => toggle(p.id)} />
                {p.image_url ? (
                  <img src={p.image_url} alt="" loading="lazy" className="size-8 shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="size-8 shrink-0 rounded-md bg-muted" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    Supplier: {(p.supplier_category_id && categoryNames.get(p.supplier_category_id)) || "—"}
                  </span>
                </span>
              </label>
            ))
          )}
        </div>

        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onReset} disabled={saving || !category?.custom}>
            Reset to supplier default
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => onSave([...picked])} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
