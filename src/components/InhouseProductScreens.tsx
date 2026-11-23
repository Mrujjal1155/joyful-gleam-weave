import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { AdminShell } from "@/components/AdminShell";
import { InhouseProductEditor } from "@/components/InhouseProductEditor";
import { InhouseStockManager } from "@/components/InhouseStockManager";
import { listInhouseProducts } from "@/lib/inhouse.functions";
import { broadcastSiteUpdate } from "@/lib/site-refresh";

export function InhouseEditorScreen({ productId }: { productId?: string }) {
  const load = useServerFn(listInhouseProducts);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-inhouse-products"], queryFn: () => load() });
  const product = productId ? data?.products.find((p) => p.id === productId) : null;
  return <AdminShell title="Products & Stock">
    {isLoading ? <p className="text-muted-foreground">Loading product…</p> : error ? <p role="alert" className="text-destructive">{error.message}</p> : productId && !product ? <p role="alert" className="text-destructive">Product not found.</p> : <InhouseProductEditor product={product ?? null} rate={data?.bdtRate ?? 0} categories={data?.categories ?? []} onClose={() => { void navigate({ to: "/admin/inhouse-products" }); }} onSaved={async (id, stock) => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["admin-inhouse-products"] }), qc.invalidateQueries({ queryKey: ["storefront"] })]);
      broadcastSiteUpdate();
      if (stock) await navigate({ to: "/admin/inhouse-products/$id/stock", params: { id } });
      else await navigate({ to: "/admin/inhouse-products" });
    }} />}
  </AdminShell>;
}

export function InhouseStockScreen({ productId }: { productId: string }) {
  const navigate = useNavigate();
  return <AdminShell title="Products & Stock"><InhouseStockManager productId={productId} onClose={() => { void navigate({ to: "/admin/inhouse-products" }); }} /></AdminShell>;
}