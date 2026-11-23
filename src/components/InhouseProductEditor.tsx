import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ImageUploadField } from "@/components/ImageUploadField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { inhouseProductInput, type InhouseProduct } from "@/lib/inhouse-product";
import { saveInhouseProduct } from "@/lib/inhouse.functions";

type Props = { product: InhouseProduct | null; rate: number; categories: { id: string; name: string }[]; onClose: () => void; onSaved: (id: string, stock: boolean) => Promise<void> };

export function InhouseProductEditor({ product, rate, categories, onClose, onSaved }: Props) {
  const save = useServerFn(saveInhouseProduct);
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [stockAfter, setStockAfter] = useState(false);
  const parsedDetails = inhouseProductInput.shape.details.safeParse(product?.details ?? []);
  const [fields, setFields] = useState({
    name: product?.name ?? "", emoji: product?.emoji ?? "", description: product?.description ?? "", image_url: product?.image_url ?? "",
    price_bdt: product ? String(Math.round(product.price_usd * rate * 100) / 100) : "",
    old_price_bdt: product?.old_price_usd != null ? String(Math.round(product.old_price_usd * rate * 100) / 100) : "",
    cost_bdt: product?.cost_usd != null ? String(Math.round(product.cost_usd * rate * 100) / 100) : "",
    category_id: product?.category_id ?? "none", delivery_time: product?.delivery_time ?? "Instant delivery", badge: product?.badge ?? "",
    important_note: product?.important_note ?? "", quick_guide: product?.quick_guide ?? "",
  });
  const [theme, setTheme] = useState<"default" | "wizard">(product?.order_theme === "wizard" ? "wizard" : "default");
  const [active, setActive] = useState(product?.active ?? false);
  const [details, setDetails] = useState(parsedDetails.success ? parsedDetails.data : []);
  function update(key: keyof typeof fields, value: string) { setFields((prev) => ({ ...prev, [key]: value })); }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const parsed = inhouseProductInput.safeParse({
      ...(product ? { id: product.id } : {}), ...fields, price_bdt: Number(fields.price_bdt),
      old_price_bdt: fields.old_price_bdt.trim() ? Number(fields.old_price_bdt) : null,
      cost_bdt: fields.cost_bdt.trim() ? Number(fields.cost_bdt) : null,
      category_id: fields.category_id === "none" ? null : fields.category_id, details, active, order_theme: theme,
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the product details."); return; }
    lock.current = true; setSaving(true);
    try { const result = await save({ data: parsed.data }); toast.success("Product saved"); await onSaved(result.id, stockAfter); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not save product"); }
    finally { lock.current = false; setSaving(false); }
  }
  const textField = (key: keyof typeof fields, label: string, numeric = false) => <div className="space-y-2"><Label htmlFor={`own-${key}`}>{label}</Label><Input id={`own-${key}`} type={numeric ? "number" : "text"} step={numeric ? "0.01" : undefined} min={numeric ? "0" : undefined} required={key === "name" || key === "price_bdt"} value={fields[key]} onChange={(e) => update(key, e.target.value)} /></div>;
  const longField = (key: "description" | "important_note" | "quick_guide", label: string) => <div className="space-y-2"><Label htmlFor={`own-${key}`}>{label}</Label><Textarea id={`own-${key}`} rows={4} maxLength={20000} value={fields[key]} onChange={(e) => update(key, e.target.value)} /></div>;
  return <section className="mx-auto max-w-5xl">
    <Button variant="outline" size="sm" disabled={saving} onClick={onClose}><ArrowLeft className="mr-2 size-4" />Back to products</Button>
    <h2 className="my-6 text-xl font-semibold">{product ? "Edit product" : "New product"}</h2>
    <form onSubmit={submit} className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">{textField("emoji", "Emoji (optional)")}{textField("name", "Product name")}{textField("price_bdt", "Sale price (BDT)", true)}{textField("old_price_bdt", "Old price (BDT, optional)", true)}{textField("cost_bdt", "Our cost per unit (BDT, optional)", true)}
        <div className="space-y-2"><Label>Category</Label><Select value={fields.category_id} onValueChange={(value) => update("category_id", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">None</SelectItem>{categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Delivery type</Label><Input value="Auto (from stock)" readOnly /></div>
        <div className="space-y-2"><Label>Checkout theme</Label><Select value={theme} onValueChange={(value) => setTheme(value === "wizard" ? "wizard" : "default")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="default">Standard</SelectItem><SelectItem value="wizard">Step-by-step</SelectItem></SelectContent></Select></div>
      </div>
      <div className="space-y-2"><Label>Website image — upload or URL</Label><ImageUploadField value={fields.image_url} onChange={(value) => update("image_url", value)} /></div>
      <div className="grid gap-5 sm:grid-cols-2">{textField("delivery_time", "Delivery time text")}{textField("badge", "Badge (optional)")}</div>
      <div className="flex items-center gap-3"><Switch id="own-active" checked={active} onCheckedChange={setActive} /><Label htmlFor="own-active">Active</Label></div>
      {longField("description", "Description / summary")}{longField("important_note", "Important note (optional)")}{longField("quick_guide", "Quick guide / setup steps (optional)")}
      <div className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><Label>Extra details</Label><Button type="button" size="sm" variant="outline" disabled={details.length >= 50} onClick={() => setDetails((prev) => [...prev, { label: "", value: "" }])}><Plus className="mr-2 size-4" />Add detail</Button></div>
        {details.map((detail, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]"><Input aria-label={`Detail ${index + 1} label`} placeholder="Label" required value={detail.label} onChange={(event) => setDetails((prev) => prev.map((d, i) => i === index ? { ...d, label: event.target.value } : d))} /><Input className="col-start-1 row-start-2 sm:col-auto sm:row-auto" aria-label={`Detail ${index + 1} value`} placeholder="Value" required value={detail.value} onChange={(event) => setDetails((prev) => prev.map((d, i) => i === index ? { ...d, value: event.target.value } : d))} /><Button type="button" size="icon" variant="ghost" aria-label={`Remove detail ${index + 1}`} onClick={() => setDetails((prev) => prev.filter((_, i) => i !== index))}><Trash2 className="size-4" /></Button></div>)}
      </div>
      {rate <= 0 && <p role="alert" className="text-sm text-destructive">Set the BDT exchange rate before saving.</p>}
      <div className="flex flex-wrap gap-3 border-t border-border pt-5"><Button type="submit" disabled={saving || rate <= 0} onClick={() => setStockAfter(false)}>{saving && <Loader2 className="mr-2 size-4 animate-spin" />}{product ? "Save product" : "Create product"}</Button><Button type="submit" variant="outline" disabled={saving || rate <= 0} onClick={() => setStockAfter(true)}>{product ? "Save & add stock" : "Create & add stock"}</Button></div>
    </form>
  </section>;
}