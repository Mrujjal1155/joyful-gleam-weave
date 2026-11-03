import { CryptoMethodLogo, CryptoMethodTitle } from "@/components/CryptoMethodLogo";
import { activeTier, bulkDiscount, tierUnitPrice, type BulkTier } from "@/lib/bulk-discount";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bitcoin,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  ShieldCheck,
  TicketPercent,
  Wallet,
} from "lucide-react";

import {
  checkCoupon,
  getStoreProduct,
  getStorePayInfo,
  placeWebsiteOrder,
  startEpsCheckout,
  startPaykoriCheckout,
  startZinipayCheckout,
  startQuickCashCheckout,
  startOxapayCheckout,
} from "@/lib/store.functions";
import { StoreShell, priceTag } from "@/components/StoreShell";
import { WizardCheckout } from "@/components/WizardCheckout";
import { ProductImage } from "@/components/ProductImage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { usePrefs } from "@/lib/prefs";
import { productionUrlFor } from "@/lib/site-url";
import { isValidPhone } from "@/lib/phone";
import epsCheckoutBanner from "@/assets/eps-checkout-banner.png.asset.json";
import { resolveQuickCashBanner } from "@/lib/quickcash-image";
import paykoriCheckoutBanner from "@/assets/paykori-checkout-banner.png.asset.json";
import zinipayCheckoutBanner from "@/assets/zinipay-checkout-banner.jpg";
import { useT } from "@/lib/i18n";
import { metaEvent } from "@/components/MetaPixel";

const STEPS = ["details", "pay", "confirm"] as const;
type Step = (typeof STEPS)[number];

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Lovable Credit" },
      {
        name: "description",
        content: "Step-by-step secure checkout: enter your details, pay with Binance Pay or USDT, then confirm your order.",
      },
      { property: "og:title", content: "Checkout — Lovable Credit" },
      { property: "og:description", content: "Step-by-step secure crypto checkout for premium digital products." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/checkout") }],
  }),
  validateSearch: (
    search: Record<string, unknown>,
  ): { id: string; qty: number; step: Step; theme?: "wizard" | "default" } => ({
    id: String(search["id"] ?? ""),
    qty: Math.max(1, Math.min(10000, Math.floor(Number(search["qty"] ?? 1) || 1))),
    step: (STEPS.includes(search["step"] as Step) ? (search["step"] as Step) : "details") as Step,
    // Admin-only preview override for the order theme; does not change stored data.
    ...(search["theme"] === "wizard" || search["theme"] === "default"
      ? { theme: search["theme"] as "wizard" | "default" }
      : {}),
  }),
  component: CheckoutPage,
});

const METHODS = [
  { id: "binance", label: "Binance Pay", key: "binance_pay_id", icon: CreditCard, hint: "Pay ID transfer" },
  { id: "usdt_bep20", label: "USDT · BEP-20", key: "usdt_bep20_address", icon: Coins, hint: "BNB Smart Chain" },
  { id: "usdt_trc20", label: "USDT · TRC-20", key: "usdt_trc20_address", icon: Bitcoin, hint: "Tron network" },
  { id: "eps", label: "Card / bKash / Nagad / Rocket", key: "eps_enabled", icon: Wallet, hint: "EPS secure gateway" },
  { id: "paykori", label: "bKash / Nagad (Pay Kori)", key: "paykori_enabled", icon: Wallet, hint: "Pay Kori secure gateway" },
  { id: "zinipay", label: "bKash / Nagad (ZiniPay)", key: "zinipay_enabled", icon: Wallet, hint: "ZiniPay secure gateway" },
  { id: "quickcash", label: "bKash / Nagad / Rocket (Quick Cash)", key: "quickcash_enabled", icon: Wallet, hint: "Quick Cash secure gateway" },
  { id: "oxapay", label: "Crypto (OxaPay)", key: "oxapay_enabled", icon: Wallet, hint: "USDT, BTC, TRX & more — OxaPay" },
] as const;

function CheckoutPage() {
  const t = useT();
  const { id, qty, step, theme } = Route.useSearch();
  const navigate = useNavigate();
  const fetchProduct = useServerFn(getStoreProduct);
  const fetchPay = useServerFn(getStorePayInfo);
  const submit = useServerFn(placeWebsiteOrder);
  const startEpsFn = useServerFn(startEpsCheckout);
  const startPaykori = useServerFn(startPaykoriCheckout);
  const startZinipay = useServerFn(startZinipayCheckout);
  const startOxapay = useServerFn(startOxapayCheckout);
  const startQuickCash = useServerFn(startQuickCashCheckout);
  const verifyCoupon = useServerFn(checkCoupon);
  const { money, usd, currency } = usePrefs();

  const {
    data: product,
    isFetchedAfterMount,
    error: productError,
  } = useQuery({
    queryKey: ["store-product", id],
    queryFn: () => fetchProduct({ data: { id } }),
    enabled: !!id,
    // Always re-read on entry so the order theme is the one the admin saved now.
    refetchOnMount: "always",
  });
  const { data: pay } = useQuery({ queryKey: ["store-pay"], queryFn: () => fetchPay() });

  // Lock the template once known, so background refreshes never swap it mid-checkout.
  const [lockedTheme, setLockedTheme] = useState<"wizard" | "default" | null>(theme ?? null);
  useEffect(() => {
    if (lockedTheme || !product || !isFetchedAfterMount) return;
    setLockedTheme(product.order_theme === "wizard" ? "wizard" : "default");
  }, [lockedTheme, product, isFetchedAfterMount]);
  useEffect(() => {
    if (theme) setLockedTheme(theme);
  }, [theme]);
  // If the fresh read fails, fall back to whatever product data we already have.
  useEffect(() => {
    if (!lockedTheme && productError && product) {
      setLockedTheme(product.order_theme === "wizard" ? "wizard" : "default");
    }
  }, [lockedTheme, productError, product]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [method, setMethod] = useState<string>("binance");
  const [txid, setTxid] = useState("");
  const [touched, setTouched] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState<{ code: string; discount: number; label: string } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // A verified coupon amount belongs to one product and quantity only.
  useEffect(() => {
    setApplied(null);
    setCouponError(null);
  }, [id, qty]);

  const subtotal = Math.round(Number(product?.price ?? 0) * qty * 100) / 100;
  const bulkTiers = ((product as { bulk_tiers?: BulkTier[] } | undefined)?.bulk_tiers ?? []) as BulkTier[];
  const bulkOff = bulkDiscount(bulkTiers, qty, Number(product?.price ?? 0));
  const discount = bulkOff > 0 ? bulkOff : applied ? Math.min(applied.discount, subtotal) : 0;
  const total = Math.round((subtotal - discount) * 100) / 100;
  const methodKey = METHODS.find((m) => m.id === method)?.key ?? "binance_pay_id";
  const isEps = method === "eps" || method === "paykori" || method === "zinipay" || method === "oxapay" || method === "quickcash";
  const address = isEps ? "" : String(pay?.[methodKey as keyof typeof pay] ?? "");

  // Field-level validation, shown once the customer tries to move on.
  const nameError = !name.trim() ? "Please enter your name." : null;
  const emailError = !email.trim()
    ? "Please enter your email address."
    : !/\S+@\S+\.\S+/.test(email.trim())
      ? "That email address does not look right."
      : null;
  const phoneError = !whatsapp.trim()
    ? "Please enter your WhatsApp number."
    : !isValidPhone(whatsapp)
      ? "That WhatsApp number does not look right."
      : null;
  const stock = Number(product?.stock ?? 0);
  const autoDelivery = product?.delivery_type === "auto";
  const stockError = !product
    ? null
    : autoDelivery && stock <= 0
      ? "This product is out of stock right now."
      : autoDelivery && qty > stock
        ? `Only ${stock} unit${stock === 1 ? "" : "s"} left — please lower the quantity.`
        : null;
  const detailsInvalid = !!(nameError || emailError || phoneError || stockError);

  // Only offer the methods the admin has switched on.
  const methods = METHODS.filter((m) => {
    if (!pay) return true;
    if (m.id === "binance") return pay.binance_pay_enabled;
    if (m.id === "eps") return pay.eps_enabled;
    if (m.id === "paykori") return pay.paykori_enabled;
    if (m.id === "zinipay") return pay.zinipay_enabled;
        if (m.id === "oxapay") return pay.oxapay_enabled;
    if (m.id === "quickcash") return pay.quickcash_enabled;
    return pay.crypto_enabled;
  });

  useEffect(() => {
    const first = methods[0];
    if (first && !methods.some((m) => m.id === method)) setMethod(first.id);
  }, [methods, method]);

  const go = (next: Step) => void navigate({ to: "/checkout", search: { id, qty, step: next } });

  function continueToPayment() {
    setTouched(true);
    if (detailsInvalid) {
      toast.error(t(nameError ?? emailError ?? phoneError ?? stockError ?? "Please check the form."));
      return;
    }
    go("pay");
  }

  useEffect(() => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  // Fire Meta InitiateCheckout once when the checkout product is known.
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (!product || checkoutTracked.current) return;
    checkoutTracked.current = true;
    metaEvent("InitiateCheckout", {
      content_ids: [product.id],
      content_name: product.name,
      content_type: "product",
      value: total,
      currency: "USD",
      num_items: qty,
    });
  }, [product?.id, qty, total]);

  // Coupons are always re-checked on the server; the browser only shows the result.
  const couponMut = useMutation({
    mutationFn: () => verifyCoupon({ data: { code: coupon, product_id: id, quantity: qty } }),
    onSuccess: (r) => {
      if (r.ok && r.code) {
        setApplied({ code: r.code, discount: r.discount, label: r.label ?? "" });
        setCouponError(null);
        toast.success(`Coupon ${r.code} applied`);
      } else {
        setApplied(null);
        setCouponError(r.error ?? "This coupon code is not valid.");
      }
    },
    onError: (e: Error) => setCouponError(e.message),
  });

  const mut = useMutation({
    mutationFn: () => {
      if (stockError) throw new Error(stockError);
      return submit({
        data: {
          product_id: id,
          quantity: qty,
          customer_name: name,
          customer_email: email,
          whatsapp: whatsapp.trim(),
          payment_method: method,
          txid: txid.trim(),
          ...(applied ? { coupon_code: applied.code } : {}),
        },
      });
    },
    onSuccess: (r) => {
      setSubmitError(null);
      toast.success(`Order #${r.order_no} placed`);
      void navigate({ to: "/order/confirmation", search: { order: String(r.order_no), email } });
    },
    onError: (e: Error) => {
      setSubmitError(e.message || "We could not place your order. Please try again.");
      toast.error(e.message);
    },
  });

  // EPS uses a hosted checkout: create the order, then send the customer to the
  // gateway. The IPN/return route settles and delivers the order.
  const epsMut = useMutation({
    mutationFn: async (): Promise<{ ok: boolean; error: string | null; url: string | null; order_no: string | null }> => {
      if (stockError) throw new Error(stockError);
      return (method === "quickcash" ? startQuickCash : method === "oxapay" ? startOxapay : method === "zinipay" ? startZinipay : method === "paykori" ? startPaykori : startEpsFn)({
        data: {
          product_id: id,
          quantity: qty,
          customer_name: name,
          customer_email: email,
          whatsapp: whatsapp.trim(),
          ...(applied ? { coupon_code: applied.code } : {}),
        },
      });
    },
    onSuccess: (r) => {
      if (r.ok && r.url) window.location.href = r.url;
      else {
        setSubmitError(r.error ?? "Could not start the payment.");
        toast.error(r.error ?? "Could not start the payment.");
      }
    },
    onError: (e: Error) => {
      setSubmitError(e.message);
      toast.error(e.message);
    },
  });

  function copy(v: string) {
    navigator.clipboard.writeText(v);
    toast.success("Copied");
  }

  if (!id) {
    return (
      <StoreShell>
        <section className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">{t("Nothing to check out")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("Pick a product first, then continue to checkout.")}</p>
          <Button asChild className="mt-6 rounded-xl">
            <Link to="/store">{t("Browse products")}</Link>
          </Button>
        </section>
      </StoreShell>
    );
  }

  // Products can opt into the step-by-step checkout theme from the admin panel.
  // Never render a template until the theme is known from a fresh fetch — a
  // cached product could carry the old theme and flash the wrong layout.
  if (!lockedTheme) {
    if (productError && !product) {
      return (
        <StoreShell>
          <section className="mx-auto max-w-3xl px-4 py-16 text-center">
            <h1 className="text-2xl font-bold">{t("Product not found")}</h1>
            <Button asChild className="mt-6 rounded-xl">
              <Link to="/store">{t("Browse products")}</Link>
            </Button>
          </section>
        </StoreShell>
      );
    }
    return (
      <StoreShell>
        <section className="mx-auto max-w-xl px-4 py-16" aria-busy="true">
          <div className="space-y-4 rounded-3xl border border-border bg-card p-6">
            <div className="mx-auto h-14 w-14 animate-pulse rounded-2xl bg-muted" />
            <div className="mx-auto h-6 w-2/3 animate-pulse rounded-full bg-muted" />
            <div className="h-12 animate-pulse rounded-2xl bg-muted" />
            <div className="h-12 animate-pulse rounded-2xl bg-muted" />
            <div className="h-12 animate-pulse rounded-full bg-muted" />
          </div>
        </section>
      </StoreShell>
    );
  }
  if (product && lockedTheme === "wizard") {
    return <WizardCheckout product={product} qty={qty} />;
  }

  const stepIndex = STEPS.indexOf(step);

  return (
    <StoreShell>
      <section className="mx-auto max-w-3xl px-4 py-8">
        <Link
          to="/store/$id"
          params={{ id }}
          search={{ buy: false }}
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {t("Back to product")}
        </Link>

        <Card className="mt-6 overflow-hidden glass-panel">
          <CardHeader className="border-b border-border/60 bg-primary/5">
            <CardTitle className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <Wallet className="h-5 w-5 text-primary" /> {t("Secure Crypto Checkout")}
              </span>
              <span className="text-primary">{priceTag(total)}</span>
            </CardTitle>
            <div className="mt-4 flex items-center gap-2">
              {[t("Details"), t("Pay"), t("Confirm")].map((s, i) => {
                const active = stepIndex >= i;
                return (
                  <div key={s} className="flex flex-1 items-center gap-2">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className={`${cn("text-[10px] sm:text-xs font-medium", active ? "text-foreground" : "text-muted-foreground")}`}>{s}</span>
                    {i < 2 && <span className={`h-px flex-1 ${stepIndex > i ? "bg-primary" : "bg-border"}`} />}
                  </div>
                );
              })}
            </div>
          </CardHeader>

          <CardContent className="pt-6">
            {/* Order summary — visible on every step */}
            <div className="mb-6 rounded-2xl border border-border bg-card p-3">
              <div className="flex items-center gap-3">
                <ProductImage
                  src={product?.image_url}
                  alt={product?.name ?? "Product"}
                  className="h-14 w-14 shrink-0 rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{product?.name ? t(product.name) : t("Loading…")}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("Quantity:")} {qty} · {product?.delivery_type === "auto" ? t("Automatic delivery") : t("Manual delivery")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-base font-extrabold text-primary">{money(total)}</p>
                  {currency !== "USD" ? <p className="text-[11px] text-muted-foreground">≈ {usd(total)} USD</p> : null}
                </div>
              </div>
              {discount > 0 ? (
                <div className="mt-3 space-y-1 border-t border-border/60 pt-3 text-xs">
                  <p className="flex justify-between text-muted-foreground">
                    <span>{t("Subtotal")}</span>
                    <span>{money(subtotal)}</span>
                  </p>
                  <p className="flex justify-between font-semibold text-success">
                    <span>{bulkOff > 0 ? "Bulk discount" : `Coupon ${applied?.code ?? ""}`}</span>
                    <span>− {money(discount)}</span>
                  </p>
                </div>
              ) : null}
            </div>

            {stockError ? (
              <p className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                {stockError}
              </p>
            ) : null}

            {step === "details" && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <Label>{t("Your name")}</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder="John Doe"
                    aria-invalid={touched && !!nameError}
                  />
                  {touched && nameError ? <p className="text-xs text-destructive">{nameError}</p> : null}
                </div>
                <div className="space-y-1">
                  <Label>{t("Your email")}</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder="you@mail.com"
                    aria-invalid={touched && !!emailError}
                  />
                  {touched && emailError ? <p className="text-xs text-destructive">{emailError}</p> : null}
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label>{t("Your WhatsApp number")}</Label>
                  <Input
                    type="tel"
                    inputMode="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder="017XXXXXXXX"
                    aria-invalid={touched && !!phoneError}
                  />
                  {touched && phoneError ? <p className="text-xs text-destructive">{t(phoneError)}</p> : null}
                </div>

                <div className="space-y-1 md:col-span-2">
                  <Label>{t("Coupon code (optional)")}</Label>
                  <div className="flex gap-2">
                    <Input
                      value={coupon}
                      onChange={(e) => {
                        setCoupon(e.target.value.toUpperCase());
                        setCouponError(null);
                      }}
                      placeholder="Enter a discount code"
                      disabled={!!applied}
                    />
                    {applied ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setApplied(null);
                          setCoupon("");
                        }}
                      >
                        Remove
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!coupon.trim() || couponMut.isPending}
                        onClick={() => couponMut.mutate()}
                      >
                        <TicketPercent className="h-4 w-4" /> {couponMut.isPending ? "Checking…" : "Apply"}
                      </Button>
                    )}
                  </div>
                  {couponError ? <p className="text-xs text-destructive">{couponError}</p> : null}
                  {applied ? (
                    <p className="text-xs text-success">
                      {applied.code} applied — {applied.label}. You save {money(discount)}.
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label>{t("Payment method")}</Label>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {methods.map((m) => {
                      const on = method === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMethod(m.id)}
                          aria-label={m.id === "eps" ? "Pay with EPS" : m.label}
                           className={`rounded-2xl border text-left transition-all hover:-translate-y-0.5 ${
                              m.id === "eps" || m.id === "paykori" || m.id === "zinipay" || m.id === "quickcash" ? "overflow-hidden p-3 sm:col-span-3" : "p-4"
                           } ${
                             on ? "border-primary bg-primary/10 card-glow" : "border-border bg-card"
                           }`}
                         >
                            {m.id === "eps" || m.id === "paykori" || m.id === "zinipay" || m.id === "quickcash" ? (
                             <>
                               <img
                                  src={m.id === "quickcash" ? resolveQuickCashBanner(pay?.quickcash_checkout_banner) : m.id === "zinipay" ? zinipayCheckoutBanner : m.id === "eps" ? epsCheckoutBanner.url : paykoriCheckoutBanner.url}
                                  alt={m.id === "quickcash" ? "Pay with QuickCash using bKash, Nagad and Rocket" : m.id === "zinipay" ? "Pay with ZiniPay using bKash and Nagad" : m.id === "eps" ? "Pay with EPS using cards, banks and mobile financial services" : "Pay with Pay Kori using bKash, Nagad, Rocket and more"}
                                 loading="eager"
                                 decoding="async"
                                 className="h-auto w-full rounded-lg object-contain"
                               />
                               <p className="mt-2 text-xs text-muted-foreground">
                                  {m.id === "quickcash" ? "Instant — QuickCash secure gateway" : m.id === "zinipay" ? "ZiniPay secure gateway" : m.id === "eps" ? "Instant — EPS secure gateway" : "Instant — Pay Kori secure gateway"} · pay {money(total)}
                               </p>
                             </>
                           ) : (
                            <span className="flex items-center gap-3">
                              <CryptoMethodLogo id={m.id} />
                              <span className="min-w-0 flex-1">
                                <CryptoMethodTitle id={m.id} label={m.label} />
                                <span className="block truncate text-xs text-muted-foreground">{m.hint}</span>
                              </span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {methods.length === 0 ? (
                    <p className="text-xs text-destructive">
                      No payment method is switched on right now. Please contact support.
                    </p>
                  ) : null}
                </div>
                <Button className="md:col-span-2" disabled={!!stockError} onClick={continueToPayment}>
                  {t("Continue to payment")} <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            )}

            {step === "pay" && (
              <div className="space-y-4">
                {isEps ? (
                  <>
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
                      <p className="text-xs uppercase tracking-widest text-muted-foreground">Amount to pay</p>
                      <p className="mt-1 text-3xl font-extrabold text-primary">{money(total)}</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        You will be taken to the secure payment page. Your product is delivered
                        automatically right after the payment succeeds.
                      </p>
                    </div>
                    <div className="flex gap-3">
                      <Button variant="outline" onClick={() => go("details")}>
                        <ArrowLeft className="h-4 w-4" /> Back
                      </Button>
                      <Button
                        className="flex-1"
                        disabled={!product || !name.trim() || !email.trim() || epsMut.isPending}
                        onClick={() => epsMut.mutate()}
                      >
                        {epsMut.isPending ? "Opening payment…" : `Pay ${priceTag(total)}`}
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
                      <p className="text-xs uppercase tracking-widest text-muted-foreground">Exact amount</p>
                      <button
                        className="mt-1 inline-flex items-center gap-2 text-3xl font-extrabold text-primary"
                        onClick={() => copy(total.toFixed(2))}
                      >
                        {total.toFixed(2)} USDT <Copy className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="rounded-2xl border border-border bg-card p-4">
                      <p className="text-xs uppercase tracking-widest text-muted-foreground">
                        Send to · {METHODS.find((m) => m.id === method)!.label}
                      </p>
                      <button
                        className="mt-2 block w-full break-all rounded-xl bg-muted/60 p-3 text-left font-mono text-xs hover:bg-muted"
                        onClick={() => address && copy(address)}
                      >
                        {address || "Not configured yet — contact support"}
                      </button>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Tap to copy. Send the exact amount, then continue.
                      </p>
                    </div>
                    {pay?.instructions ? (
                      <p className="whitespace-pre-wrap rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
                        {pay.instructions}
                      </p>
                    ) : null}
                    <div className="flex gap-3">
                      <Button variant="outline" onClick={() => go("details")}>
                        <ArrowLeft className="h-4 w-4" /> Back
                      </Button>
                      <Button className="flex-1" onClick={() => go("confirm")}>
                        I have paid <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}

            {step === "confirm" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <Label>{t("Transaction ID")} ({t("optional")})</Label>
                  <Input
                    value={txid}
                    onChange={(e) => {
                      setTxid(e.target.value);
                      setSubmitError(null);
                    }}
                    placeholder="Paste TXID / Binance order id (optional)"
                  />
                  <p className="text-xs text-muted-foreground">
                    Payment is verified automatically via the blockchain/API and delivered to {email || "your email"}. Adding the TXID speeds it up, but you can place the order without it.
                  </p>
                </div>
                <ul className="space-y-1.5 rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
                  <li className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-success" /> Receipt goes to {email || "your email"}
                  </li>
                  <li className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Track your order any time from the tracking page
                  </li>
                </ul>
                {submitError ? (
                  <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                    <p className="font-semibold">Your order was not placed</p>
                    <p className="mt-1 text-xs">{submitError}</p>
                  </div>
                ) : null}
                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => go("pay")}>
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                  <Button
                    className="flex-1"
                    disabled={!product || !!stockError || mut.isPending}
                    onClick={() => mut.mutate()}
                  >
                    {mut.isPending ? "Placing order…" : `Place order · ${priceTag(total)}`}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </StoreShell>
  );
}
