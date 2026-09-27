import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";

import { listAdminCategories, saveCategoryIcon, saveCategoryProducts, type AdminCategory } from "@/lib/admin.functions";
import { AdminShell, AdminPanel } from "@/components/AdminShell";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ImageUploadField } from "@/components/ImageUploadField";
import { CategoryProductsDialog } from "@/components/CategoryProductsDialog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/categories")({
  head: () => ({
    meta: [
      { title: "Category logos — Store Admin" },
      {
        name: "description",
        content: "Upload a custom logo for every product category shown on the storefront.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Category logos — Store Admin" },
      { property: "og:description", content: "Upload your own category logos for the storefront." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CategoriesPage,
});

function CategoriesPage() {
  const qc = useQueryClient();
  const fetchCategories = useServerFn(listAdminCategories);
  const saveIcon = useServerFn(saveCategoryIcon);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => fetchCategories(),
  });

  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [managing, setManaging] = useState<AdminCategory | null>(null);
  const [savingMembers, setSavingMembers] = useState(false);
  const saveMembers = useServerFn(saveCategoryProducts);

  const categories = data?.categories ?? [];
  const categoryNames = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  async function persistMembers(ids: string[], reset = false) {
    if (!managing) return;
    setSavingMembers(true);
    try {
      await saveMembers({ data: { category_id: managing.id, product_ids: ids, reset } });
      toast.success(reset ? `${managing.name} reset to supplier default` : `${ids.length} products saved in ${managing.name}`);
      setManaging(null);
      void qc.invalidateQueries({ queryKey: ["admin-categories"] });
      void qc.invalidateQueries({ queryKey: ["storefront"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSavingMembers(false);
    }
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(term));
  }, [q, categories]);

  const valueOf = (c: AdminCategory) => (draft[c.id] !== undefined ? draft[c.id]! : c.icon_url ?? "");

  async function save(c: AdminCategory) {
    setSaving(c.id);
    try {
      await saveIcon({ data: { category_id: c.id, icon_url: valueOf(c) } });
      toast.success(`Logo saved for ${c.name}`);
      setDraft((prev) => {
        const next = { ...prev };
        delete next[c.id];
        return next;
      });
      void qc.invalidateQueries({ queryKey: ["admin-categories"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the logo");
    } finally {
      setSaving(null);
    }
  }

  return (
    <AdminShell
      title="Category logos"
      subtitle="Upload your own logo for each product category"
    >
      <AdminPanel title="Recommended image">
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li>
            <strong className="text-foreground">Size:</strong> square image, 256 × 256 px (min 128 × 128 px,
            max 512 × 512 px)
          </li>
          <li>
            <strong className="text-foreground">Format:</strong> PNG or SVG with a transparent background
            (JPG, WEBP, AVIF and ICO also work)
          </li>
          <li>
            <strong className="text-foreground">File size:</strong> under 200 KB is ideal — maximum 4 MB
          </li>
          <li>
            <strong className="text-foreground">Tip:</strong> keep the logo centred with a little padding; it is
            displayed at about 44 × 44 px on the homepage and 16 × 16 px on the store filter pills.
          </li>
          <li>Leave the field empty and save to fall back to the automatic icon.</li>
        </ul>
      </AdminPanel>

      <AdminPanel
        title={`${filtered.length} categories`}
        action={
          <label className="flex w-full items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-1.5 sm:w-auto">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search categories…"
              className="w-full min-w-0 bg-transparent text-sm outline-none sm:w-56"
            />
          </label>
        }
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading categories…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No categories found.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((c) => (
              <div key={c.id} className="rounded-xl border border-border/60 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                    <CategoryIcon name={c.name} iconUrl={valueOf(c)} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.product_count} products{c.custom ? " · custom" : " · supplier default"}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setManaging(c)}>
                    Manage
                  </Button>
                </div>

                <div className="mt-3 space-y-2">
                  <ImageUploadField
                    value={valueOf(c)}
                    onChange={(url) => setDraft((prev) => ({ ...prev, [c.id]: url }))}
                    placeholder="Logo URL (256 × 256 px)"
                  />
                  <Button size="sm" onClick={() => void save(c)} disabled={saving === c.id}>
                    {saving === c.id ? "Saving…" : "Save logo"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminPanel>

      <CategoryProductsDialog
        category={managing}
        products={data?.products ?? []}
        initial={managing ? data?.members?.[managing.id] ?? [] : []}
        categoryNames={categoryNames}
        saving={savingMembers}
        onClose={() => setManaging(null)}
        onSave={(ids) => void persistMembers(ids)}
        onReset={() => void persistMembers([], true)}
      />
    </AdminShell>
  );
}
