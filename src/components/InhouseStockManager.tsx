import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ChevronLeft, ChevronRight, Trash2, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listInhouseStock, retireInhouseStock, uploadInhouseStock } from "@/lib/inhouse.functions";
import { stockFormats, stockPreview, type StockFormat } from "@/lib/inhouse-stock";
import { broadcastSiteUpdate } from "@/lib/site-refresh";

const formatNames: Record<StockFormat, string> = { auto: "Auto detect", lines: "One item per line", "email-password": "email:password", pipe: "email | password | note", csv: "CSV (comma separated)", blocks: "Multi-line block (separated by ---)", json: "JSON array" };

export function InhouseStockManager({ productId, onClose }: { productId: string; onClose: () => void }) {
  const load = useServerFn(listInhouseStock);
  const upload = useServerFn(uploadInhouseStock);
  const retire = useServerFn(retireInhouseStock);
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useQuery({ queryKey: ["inhouse-stock", productId, page], queryFn: () => load({ data: { product_id: productId, page } }), refetchInterval: 15000 });
  const [format, setFormat] = useState<StockFormat>("auto");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [retiring, setRetiring] = useState<string | null>(null);
  const [result, setResult] = useState<{ added: number; duplicates: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const preview = useMemo(() => stockPreview(text, format), [text, format]);
  async function refresh() {
    await Promise.all([qc.invalidateQueries({ queryKey: ["inhouse-stock", productId] }), qc.invalidateQueries({ queryKey: ["admin-inhouse-products"] }), qc.invalidateQueries({ queryKey: ["storefront"] })]);
    broadcastSiteUpdate();
  }
  async function submit() {
    if (lock.current || !preview.items.length || preview.error) return;
    lock.current = true; setBusy(true);
    try {
      const summary = await upload({ data: { product_id: productId, format, text } });
      setResult(summary); setText(""); setPage(0); await refresh();
      toast.success(`${summary.added} items added · ${summary.duplicates} duplicates skipped`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Stock upload failed"); }
    finally { setBusy(false); lock.current = false; }
  }
  return <section className="space-y-6">
    <Button variant="outline" size="sm" onClick={onClose}><ArrowLeft className="mr-2 size-4" />Back to products</Button>
    <div><h2 className="break-words text-xl font-semibold">Bulk stock — {data?.product.name ?? "…"}</h2><p className="mt-2 text-sm text-muted-foreground">{data?.product.available_stock ?? 0} available / {data?.total ?? 0} total · {data?.product.sold_count ?? 0} sold</p></div>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-4"><div className="space-y-2"><Label>Format</Label><Select value={format} onValueChange={(value) => { if (stockFormats.some((f) => f === value)) setFormat(value as StockFormat); }}><SelectTrigger aria-label="Stock format"><SelectValue /></SelectTrigger><SelectContent>{stockFormats.map((f) => <SelectItem key={f} value={f}>{formatNames[f]}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label htmlFor="stock-data">Paste bulk data</Label><Textarea id="stock-data" className="min-h-64 font-mono text-sm" maxLength={2000000} placeholder="Paste stock items…" value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} /></div>
        <input ref={fileRef} type="file" accept=".txt,.csv,.json,text/plain,text/csv,application/json" className="hidden" onChange={async (event) => {
          const file = event.target.files?.[0]; if (!file) return;
          if (file.size > 2000000) { toast.error("File is too large (max 2 MB)."); return; }
          try { setText(await file.text()); setResult(null); } catch { toast.error("Could not read file."); }
          event.target.value = "";
        }} />
        <div className="flex flex-wrap gap-2"><Button disabled={busy || !preview.items.length || !!preview.error} onClick={submit}>{busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Upload className="mr-2 size-4" />}Upload items</Button><Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>Choose file</Button><Button variant="ghost" disabled={busy} onClick={() => { setText(""); setResult(null); }}>Clear</Button></div>
        {result && <p role="status" className="text-sm text-success">{result.added} added · {result.duplicates} duplicates skipped</p>}
        {preview.error && <p role="alert" className="text-sm text-destructive">{preview.error}</p>}
      </div>
      <div className="space-y-3"><Label>Delivery preview (as the buyer receives it)</Label><p className="text-xs text-muted-foreground">{preview.items.length} items · {preview.duplicates} duplicates in this batch</p><div className="max-h-96 overflow-y-auto rounded-md border border-border bg-muted/30 p-4">
        {!preview.items.length ? <p className="text-sm text-muted-foreground">No items</p> : preview.items.slice(0, 10).map((item, index) => <div key={index} className="border-b border-border py-3 last:border-0"><span className="text-xs text-muted-foreground">{index + 1} of {preview.items.length}</span><pre className="mt-2 whitespace-pre-wrap break-words font-mono text-sm [overflow-wrap:anywhere]">{item.content}</pre></div>)}
      </div></div>
    </div>
    <div className="border-t border-border pt-5"><h3 className="mb-3 font-semibold">Stock items</h3>{isLoading ? <p className="text-muted-foreground">Loading stock…</p> : error ? <p role="alert" className="text-destructive">{error.message}</p> : !data?.items.length ? <p className="text-sm text-muted-foreground">No stock items</p> : <div className="divide-y divide-border">{data.items.map((item) => <article key={item.id} className="flex items-start gap-3 py-3"><div className="min-w-0 flex-1"><pre className="whitespace-pre-wrap break-words font-mono text-xs [overflow-wrap:anywhere]">{item.content}</pre>{item.order_no && <p className="mt-2 text-xs text-muted-foreground">Order: {item.order_no}</p>}</div><span className="shrink-0 rounded border border-border bg-muted px-2 py-1 text-xs">{item.status}</span>{item.status === "available" && <Button size="icon" variant="ghost" disabled={retiring !== null} aria-label="Remove unused stock" onClick={async () => {
        if (!window.confirm("Remove this unused stock item? It cannot be uploaded again.")) return;
        setRetiring(item.id); try { await retire({ data: { id: item.id } }); await refresh(); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not remove stock"); } finally { setRetiring(null); }
      }}><Trash2 className="size-4" /></Button>}</article>)}</div>}
      <div className="mt-4 flex items-center justify-end gap-3"><Button size="icon" variant="outline" aria-label="Previous stock page" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="size-4" /></Button><span className="text-sm">{page + 1} / {Math.max(1, Math.ceil((data?.total ?? 0) / 50))}</span><Button size="icon" variant="outline" aria-label="Next stock page" disabled={(page + 1) * 50 >= (data?.total ?? 0)} onClick={() => setPage((p) => p + 1)}><ChevronRight className="size-4" /></Button></div>
    </div>
  </section>;
}