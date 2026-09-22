import { createFileRoute, Link } from "@tanstack/react-router";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";

import { StoreShell } from "@/components/StoreShell";
import { ProductImage } from "@/components/ProductImage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCart } from "@/lib/cart";
import { usePrefs } from "@/lib/prefs";
import { productionUrlFor } from "@/lib/site-url";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "Your cart — Lovable Credit" },
      { name: "description", content: "Review the products you saved and continue to secure checkout." },
      { property: "og:title", content: "Your cart — Lovable Credit" },
      { property: "og:description", content: "Review saved products and check out securely." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/cart") }],
  }),
  component: CartPage,
});

function CartPage() {
  const t = useT();
  const { items, setQty, remove, clear, subtotal } = useCart();
  const { money } = usePrefs();

  return (
    <StoreShell>
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <ShoppingCart className="h-5 w-5 text-primary" /> {t("Your cart")}
              </CardTitle>
              <CardDescription>
                {t("Pay once for the whole cart — every product is delivered automatically, one after another.")}
              </CardDescription>
            </div>
            {items.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={clear}>
                {t("Clear all")}
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {items.length === 0 ? (
              <div className="space-y-4 py-8 text-center">
                <p className="text-muted-foreground">{t("Your cart is empty.")}</p>
                <Button asChild>
                  <Link to="/store">{t("Browse products")}</Link>
                </Button>
              </div>
            ) : (
              <>
                {items.map((i) => (
                  <div
                    key={i.id}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/30 p-3 sm:flex-row sm:items-center"
                  >
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-background">
                      <ProductImage src={i.image_url} alt={i.name} className="h-full w-full" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{t(i.name)}</p>
                      <p className="text-sm text-primary">{money(i.price)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="secondary" size="icon" className="h-9 w-9" onClick={() => setQty(i.id, i.qty - 1)}>
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-8 text-center text-sm font-bold">{i.qty}</span>
                      <Button variant="secondary" size="icon" className="h-9 w-9" onClick={() => setQty(i.id, i.qty + 1)}>
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button asChild size="sm">
                        <Link to="/checkout" search={{ id: i.id, qty: i.qty, step: "details" as const }}>
                          {t("Checkout")}
                        </Link>
                      </Button>
                      <Button variant="ghost" size="icon" className="h-9 w-9 text-destructive" onClick={() => remove(i.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}

                <div className="flex items-center justify-between border-t border-border pt-4 text-sm">
                  <span className="text-muted-foreground">{t("Cart total")}</span>
                  <span className="text-lg font-extrabold text-primary">{money(subtotal)}</span>
                </div>

                <Button asChild size="lg" className="w-full">
                  <Link to="/cart-checkout">{t("Checkout all products")}</Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </StoreShell>
  );
}
