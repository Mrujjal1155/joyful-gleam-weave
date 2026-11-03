/**
 * Cart checkout: pay once for every product in the cart. After the payment is
 * confirmed each product is delivered one after another, in cart order.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, ShoppingCart } from "lucide-react";

import { StoreShell } from "@/components/StoreShell";
import { ProductImage } from "@/components/ProductImage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCart } from "@/lib/cart";
import { usePrefs } from "@/lib/prefs";
import { useI18n } from "@/lib/i18n";
import { getStorePayInfo, placeCartOrder, startEpsCartCheckout } from "@/lib/store.functions";
import { productionUrlFor } from "@/lib/site-url";
import { metaEvent } from "@/components/MetaPixel";

export const Route = createFileRoute("/cart-checkout")({
  head: () => ({
    meta: [
      { title: "Cart checkout — Lovable Credit" },
      { name: "description", content: "Pay once for every product in your cart and get each item delivered instantly." },
      { property: "og:title", content: "Cart checkout — Lovable Credit" },
      { property: "og:description", content: "One payment for the whole cart, instant delivery for every product." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/cart-checkout") }],
  }),
  component: CartCheckoutPage,
});

function CartCheckoutPage() {
  const { items, subtotal, clear } = useCart();
  const { money } = usePrefs();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [method, setMethod] = useState("eps");
  const [txid, setTxid] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string[] | null>(null);
  const cartSnapshotRef = useRef<{ ids: string[]; value: number; qty: number } | null>(null);

  const { data: pay } = useQuery({ queryKey: ["pay-info"], queryFn: () => getStorePayInfo() });
  const payCart = useServerFn(placeCartOrder);
  const startEps = useServerFn(startEpsCartCheckout);

  const methods = useMemo(() => {
    const list: { id: string; label: string; hint: string }[] = [];
    if (pay?.eps_enabled) list.push({ id: "eps", label: t("Card / bKash / Nagad / Rocket"), hint: t("Secure online payment") });
    if (pay?.binance_pay_enabled) list.push({ id: "binance", label: t("Binance Pay"), hint: pay.binance_pay_id });
    if (pay?.crypto_enabled) {
      list.push({ id: "usdt_bep20", label: t("USDT (BEP-20)"), hint: pay.usdt_bep20_address });
      list.push({ id: "usdt_trc20", label: t("USDT (TRC-20)"), hint: pay.usdt_trc20_address });
    }
    return list;
  }, [pay, t]);

  const active = methods.find((m) => m.id === method) ?? methods[0];
  const payload = {
    items: items.map((i) => ({ product_id: i.id, quantity: i.qty })),
    customer_name: name.trim(),
    customer_email: email.trim(),
    ...(whatsapp.trim() ? { whatsapp: whatsapp.trim() } : {}),
  };

  const submitLock = useRef(false);
  const submit = useMutation({
    mutationFn: async () => {
      setError(null);
      // Capture cart totals before clear() empties the cart.
      cartSnapshotRef.current = {
        ids: items.map((i) => i.id),
        value: subtotal,
        qty: items.reduce((n, i) => n + i.qty, 0),
      };
      if (active?.id === "eps") {
        const res = await startEps({ data: payload });
        if (!res.ok || !res.url) throw new Error(res.error ?? t("Could not start the payment."));
        clear();
        window.location.href = res.url;
        return null;
      }
      const res = await payCart({ data: { ...payload, payment_method: active?.id ?? "binance", txid: txid.trim() } });
      if (!res.ok) throw new Error(res.error ?? t("Payment could not be verified."));
      clear();
      return res.order_nos;
    },
    onSuccess: (orders) => {
      if (orders) setDone(orders);
    },
    onError: (e: Error) => setError(e.message),
  });

  const ready =
    items.length > 0 &&
    name.trim().length > 1 &&
    /\S+@\S+\.\S+/.test(email) &&
    (active?.id === "eps" || txid.trim().length > 5);

  // Fire Meta InitiateCheckout once for the whole cart.
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (!items.length || checkoutTracked.current) return;
    checkoutTracked.current = true;
    metaEvent("InitiateCheckout", {
      content_ids: items.map((i) => i.id),
      value: subtotal,
      currency: "USD",
      num_items: items.reduce((n, i) => n + i.qty, 0),
    });
  }, [items, subtotal]);

  // Fire Meta Purchase once after a successful cart payment.
  const purchaseTracked = useRef(false);
  useEffect(() => {
    if (!done || !done.length || purchaseTracked.current) return;
    const snap = cartSnapshotRef.current;
    if (!snap) return;
    purchaseTracked.current = true;
    metaEvent("Purchase", {
      content_ids: snap.ids,
      value: snap.value,
      currency: "USD",
      num_items: snap.qty,
      order_number: done.join(", "),
    });
  }, [done]);

  if (done) {
    return (
      <StoreShell>
        <div className="mx-auto w-full max-w-2xl px-4 py-12">
          <Card className="rounded-2xl text-center">
            <CardHeader>
              <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
              <CardTitle className="text-2xl">{t("All products delivered")}</CardTitle>
              <CardDescription>{t("Every item was delivered in order. Check your email or the tracking page.")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="space-y-1 text-sm font-semibold">
                {done.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
              <Button asChild>
                <Link to="/track">{t("Track order")}</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </StoreShell>
    );
  }

  return (
    <StoreShell>
      <div className="mx-auto w-full max-w-3xl px-4 py-10">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <ShoppingCart className="h-5 w-5 text-primary" /> {t("Checkout your cart")}
            </CardTitle>
            <CardDescription>
              {t("One payment for every product. Each item is delivered automatically, one after another.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {items.length === 0 ? (
              <div className="space-y-4 py-6 text-center">
                <p className="text-muted-foreground">{t("Your cart is empty.")}</p>
                <Button asChild>
                  <Link to="/store">{t("Browse products")}</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  {items.map((i) => (
                    <div key={i.id} className="flex items-center gap-3 rounded-xl border border-border bg-secondary/30 p-3">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-background">
                        <ProductImage src={i.image_url} alt={i.name} className="h-full w-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{t(i.name)}</p>
                        <p className="text-xs text-muted-foreground">x{i.qty}</p>
                      </div>
                      <span className="text-sm font-semibold text-primary">{money(i.price * i.qty)}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t border-border pt-3">
                    <span className="text-sm text-muted-foreground">{t("Cart total")}</span>
                    <span className="text-lg font-extrabold text-primary">{money(subtotal)}</span>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="cc-name">{t("Full name")}</Label>
                    <Input id="cc-name" value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cc-email">{t("Email address")}</Label>
                    <Input id="cc-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="cc-wa">{t("WhatsApp number (optional)")}</Label>
                    <Input id="cc-wa" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>{t("Payment method")}</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {methods.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMethod(m.id)}
                        className={`rounded-xl border p-3 text-left text-sm transition ${
                          active?.id === m.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                        }`}
                      >
                        <span className="block font-semibold">{m.label}</span>
                        <span className="block truncate text-xs text-muted-foreground">{m.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {active && active.id !== "eps" ? (
                  <div className="space-y-2">
                    <Label htmlFor="cc-txid">{t("Transaction ID (TXID)")}</Label>
                    <Input id="cc-txid" value={txid} onChange={(e) => setTxid(e.target.value)} />
                    <p className="text-xs text-muted-foreground">
                      {t("Send the full cart total to the address above, then paste the transaction ID here.")}
                    </p>
                  </div>
                ) : null}

                {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}

                <Button className="w-full" disabled={!ready || submit.isPending || submitLock.current} onClick={() => { if (submitLock.current) return; submitLock.current = true; submit.mutate(undefined, { onError: () => { submitLock.current = false; } }); }}>
                  {submit.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {active?.id === "eps" ? t("Pay {amount} securely", { amount: money(subtotal) }) : t("Confirm payment")}
                </Button>
                <Button variant="ghost" className="w-full" onClick={() => void navigate({ to: "/cart" })}>
                  {t("Back to cart")}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </StoreShell>
  );
}
