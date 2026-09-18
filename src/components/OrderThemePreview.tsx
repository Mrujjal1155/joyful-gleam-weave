import { ArrowRight, CreditCard, Mail, Wallet } from "lucide-react";
import { ProductImage } from "@/components/ProductImage";

/**
 * Small live mock of the checkout a customer sees for the selected order
 * theme. Purely visual — it reflects the unsaved edits in the product form.
 */
export function OrderThemePreview({
  theme,
  name,
  image,
  priceLabel,
}: {
  theme: "default" | "wizard";
  name: string;
  image: string | null;
  priceLabel: string;
}) {
  if (theme === "wizard") {
    return (
      <div className="space-y-3 rounded-xl border border-border bg-background p-3 text-[11px]">
        <div className="mx-auto flex w-max gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-1 w-8 rounded-full ${i === 0 ? "wizard-gradient" : "bg-muted"}`} />
          ))}
        </div>
        <div className="space-y-2 rounded-lg border border-border/60 p-3 text-center">
          <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-warning/15 text-warning">
            <Mail className="h-4 w-4" />
          </span>
          <p className="text-sm font-bold">কোথায় ডেলিভারি পাঠাবো?</p>
          <p className="text-muted-foreground">যে ইমেইলে {name || "this product"} পেতে চান</p>
          <div className="rounded-lg border border-border bg-muted/40 py-2 text-muted-foreground">your@email.com</div>
          <div className="rounded-lg border border-border bg-muted/40 py-2 text-muted-foreground">
            হোয়াটসঅ্যাপ নম্বর
          </div>
          <div className="wizard-gradient rounded-full py-2 font-bold text-white">এগিয়ে যান — প্রায় শেষ!</div>
        </div>
        <p className="text-center text-muted-foreground">
          4 screens: email → order review (with coupon) → payment → transaction ID
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-background p-3 text-[11px]">
      <div className="flex items-center gap-2">
        {["Details", "Pay", "Confirm"].map((s, i) => (
          <div key={s} className="flex flex-1 items-center gap-1.5">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                i === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              {i + 1}
            </span>
            <span className={i === 0 ? "font-medium" : "text-muted-foreground"}>{s}</span>
            {i < 2 && <span className="h-px flex-1 bg-border" />}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-border/60 p-2">
        <ProductImage src={image} alt={name} className="h-8 w-8 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{name || "Product name"}</p>
          <p className="text-muted-foreground">Quantity: 1</p>
        </div>
        <span className="font-bold text-primary">{priceLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-border bg-muted/40 py-2 text-center text-muted-foreground">Your name</div>
        <div className="rounded-lg border border-border bg-muted/40 py-2 text-center text-muted-foreground">Email</div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[Wallet, CreditCard, CreditCard].map((Icon, i) => (
          <div key={i} className="flex items-center justify-center rounded-lg border border-border py-2">
            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-1 rounded-lg bg-primary py-2 font-semibold text-primary-foreground">
        Continue to payment <ArrowRight className="h-3 w-3" />
      </div>
      <p className="text-center text-muted-foreground">
        One page: details + coupon → payment address → transaction ID
      </p>
    </div>
  );
}
