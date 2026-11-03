import { CryptoMethodLogo, CryptoMethodTitle } from "@/components/CryptoMethodLogo";
import { activeTier, bulkDiscount, tierUnitPrice, type BulkTier } from "@/lib/bulk-discount";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Clock, Copy, CreditCard, Mail, Minus, Plus, ShieldCheck, TicketPercent, Wallet, Zap } from "lucide-react";
import { toast } from "sonner";

import {
  checkCoupon,
  getStorePayInfo,
  placeWebsiteOrder,
  startEpsCheckout,
  startPaykoriCheckout,
  startZinipayCheckout,
  startQuickCashCheckout,
  startOxapayCheckout,
  type StoreProduct,
} from "@/lib/store.functions";
import { StoreShell } from "@/components/StoreShell";
import { ProductImage } from "@/components/ProductImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePrefs } from "@/lib/prefs";
import { isValidPhone } from "@/lib/phone";
import epsCheckoutBanner from "@/assets/eps-checkout-banner.png.asset.json";
import quickcashCheckoutBanner from "@/assets/quickcash-checkout-banner.png.asset.json";
import paykoriCheckoutBanner from "@/assets/paykori-checkout-banner.png.asset.json";
import zinipayCheckoutBanner from "@/assets/zinipay-checkout-banner.jpg";

const METHODS = [
  { id: "eps", label: "কার্ড / বিকাশ / নগদ / রকেট", hint: "EPS সিকিউর গেটওয়ে", icon: Wallet },
  { id: "paykori", label: "বিকাশ / নগদ (Pay Kori)", hint: "Pay Kori সিকিউর গেটওয়ে", icon: Wallet },
  { id: "zinipay", label: "বিকাশ / নগদ (ZiniPay)", hint: "ZiniPay সিকিউর গেটওয়ে", icon: Wallet },
  { id: "quickcash", label: "বিকাশ / নগদ / রকেট (Quick Cash)", hint: "Quick Cash সিকিউর গেটওয়ে", icon: Wallet },
  { id: "oxapay", label: "ক্রিপ্টো (OxaPay)", icon: Wallet, hint: "USDT, BTC, TRX ও আরও — OxaPay" },
  { id: "binance", label: "Binance Pay", hint: "Pay ID transfer", icon: CreditCard },
  { id: "usdt_bep20", label: "USDT · BEP-20", hint: "BNB Smart Chain", icon: CreditCard },
  { id: "usdt_trc20", label: "USDT · TRC-20", hint: "Tron network", icon: CreditCard },
] as const;

const TOTAL_STEPS = 4;

/**
 * Step-by-step ("wizard") checkout theme. Admins switch this on per product;
 * it uses exactly the same order + payment logic as the default checkout.
 */
export function WizardCheckout({ product, qty: initialQty }: { product: StoreProduct; qty: number }) {
  const navigate = useNavigate();
  const fetchPay = useServerFn(getStorePayInfo);
  const submit = useServerFn(placeWebsiteOrder);
  const startEpsFn = useServerFn(startEpsCheckout);
  const startPaykori = useServerFn(startPaykoriCheckout);
  const startZinipay = useServerFn(startZinipayCheckout);
  const startOxapay = useServerFn(startOxapayCheckout);
  const startQuickCash = useServerFn(startQuickCashCheckout);
  const verifyCoupon = useServerFn(checkCoupon);
  const { money } = usePrefs();

  const { data: pay } = useQuery({ queryKey: ["store-pay"], queryFn: () => fetchPay() });

  const [step, setStep] = useState(1);
  const [qty, setQty] = useState(Math.max(1, initialQty));
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [method, setMethod] = useState<string>("eps");
  const [txid, setTxid] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(30 * 60);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState<{ code: string; discount: number; label: string } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const subtotal = Math.round(Number(product.price) * qty * 100) / 100;
  const bulkTiers = ((product as { bulk_tiers?: BulkTier[] }).bulk_tiers ?? []) as BulkTier[];
  const bulkOff = bulkDiscount(bulkTiers, qty, Number(product.price));
  const discount = bulkOff > 0 ? bulkOff : applied ? Math.min(applied.discount, subtotal) : 0;
  const total = Math.round((subtotal - discount) * 100) / 100;

  const emailError = !email.trim()
    ? "ইমেইল দিন।"
    : !/\S+@\S+\.\S+/.test(email.trim())
      ? "ইমেইল ঠিকানাটি সঠিক নয়।"
      : null;
  const stock = Number(product.stock ?? 0);
  const autoDelivery = product.delivery_type === "auto";
  const stockError =
    autoDelivery && stock <= 0
      ? "এই প্রোডাক্টটি এখন স্টকে নেই।"
      : autoDelivery && qty > stock
        ? `স্টকে আছে মাত্র ${stock} টি — পরিমাণ কমান।`
        : null;

  const methods = useMemo(
    () =>
      METHODS.filter((m) => {
        if (!pay) return true;
        if (m.id === "binance") return pay.binance_pay_enabled;
        if (m.id === "eps") return pay.eps_enabled;
        if (m.id === "paykori") return pay.paykori_enabled;
        if (m.id === "zinipay") return pay.zinipay_enabled;
        if (m.id === "oxapay") return pay.oxapay_enabled;
        if (m.id === "quickcash") return pay.quickcash_enabled;
        return pay.crypto_enabled;
      }),
    [pay],
  );

  useEffect(() => {
    const first = methods[0];
    if (first && !methods.some((m) => m.id === method)) setMethod(first.id);
  }, [methods, method]);

  useEffect(() => {
    if (step < 3) return;
    const t = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [step]);

  useEffect(() => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  // Quantity changes invalidate any applied coupon — the amount must be re-checked.
  useEffect(() => {
    setApplied(null);
  }, [qty]);

  const mmss = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")} : ${String(secondsLeft % 60).padStart(2, "0")}`;
  const isEps = method === "eps" || method === "paykori" || method === "zinipay" || method === "oxapay" || method === "quickcash";
  const addressKey =
    method === "binance" ? "binance_pay_id" : method === "usdt_bep20" ? "usdt_bep20_address" : "usdt_trc20_address";
  const address = isEps ? "" : String(pay?.[addressKey as keyof typeof pay] ?? "");

  const couponMut = useMutation({
    mutationFn: () => verifyCoupon({ data: { code: coupon, product_id: product.id, quantity: qty } }),
    onSuccess: (r) => {
      if (r.ok && r.code) {
        setApplied({ code: r.code, discount: r.discount, label: r.label ?? "" });
        setCouponError(null);
        toast.success(`কুপন ${r.code} প্রয়োগ হয়েছে`);
      } else {
        setApplied(null);
        setCouponError(r.error ?? "কুপন কোডটি সঠিক নয়।");
      }
    },
    onError: (e: Error) => setCouponError(e.message),
  });

  const payLock = useRef(false);
  const orderLock = useRef(false);
  const epsMut = useMutation({
    mutationFn: async (): Promise<{ ok: boolean; error: string | null; url: string | null; order_no: string | null }> => {
      if (stockError) throw new Error(stockError);
      return (method === "quickcash" ? startQuickCash : method === "oxapay" ? startOxapay : method === "zinipay" ? startZinipay : method === "paykori" ? startPaykori : startEpsFn)({
        data: {
          product_id: product.id,
          quantity: qty,
          customer_name: email,
          customer_email: email,
          whatsapp,
          ...(applied ? { coupon_code: applied.code } : {}),
        },
      });
    },
    onSuccess: (r) => {
      if (r.ok && r.url) window.location.href = r.url;
      else {
        payLock.current = false;
        setSubmitError(r.error ?? "পেমেন্ট শুরু করা যায়নি।");
        toast.error(r.error ?? "পেমেন্ট শুরু করা যায়নি।");
      }
    },
    onError: (e: Error) => {
      payLock.current = false;
      setSubmitError(e.message);
      toast.error(e.message);
    },
  });

  const [copied, setCopied] = useState(false);
  const copyAddress = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = address;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    toast.success("ঠিকানা কপি হয়েছে");
    window.setTimeout(() => setCopied(false), 2000);
  };

  const orderMut = useMutation({
    mutationFn: () => {
      if (stockError) throw new Error(stockError);
      return submit({
        data: {
          product_id: product.id,
          quantity: qty,
          customer_name: email,
          customer_email: email,
          whatsapp,
          payment_method: method,
          txid: txid.trim(),
          ...(applied ? { coupon_code: applied.code } : {}),
        },
      });
    },
    onSuccess: (r) => {
      setSubmitError(null);
      toast.success(`অর্ডার #${r.order_no} জমা হয়েছে`);
      void navigate({ to: "/order/confirmation", search: { order: String(r.order_no), email } });
    },
    onError: (e: Error) => {
      setSubmitError(e.message || "অর্ডারটি জমা হয়নি। আবার চেষ্টা করুন।");
      toast.error(e.message);
    },
  });

  const emailOk = !emailError;
  const phoneError = !whatsapp.trim()
    ? "WhatsApp নম্বর দিন।"
    : !isValidPhone(whatsapp)
      ? "WhatsApp নম্বরটি সঠিক নয়।"
      : null;

  return (
    <StoreShell>
      <section className="mx-auto max-w-xl px-4 py-8">
        {step === 1 ? (
          <Link
            to="/store/$id"
            params={{ id: product.id }}
            search={{ buy: false }}
            className="mx-auto flex w-max items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> পেছনে
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="mx-auto flex w-max items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> পেছনে
          </button>
        )}

        {/* progress */}
        <div className="mx-auto mt-5 flex w-max items-center gap-2">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <span
              key={i}
              className={`h-1 w-14 rounded-full ${i < step ? "wizard-gradient" : "bg-muted"}`}
              aria-hidden
            />
          ))}
        </div>

        <div className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-lg">
          {step === 1 && (
            <div className="space-y-5 text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-warning/15 text-warning">
                <Mail className="h-7 w-7" />
              </span>
              <div>
                <h1 className="text-2xl font-extrabold">আপনার তথ্য দিন</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  অর্ডার আপডেট ও সাপোর্টের জন্য আপনার ইমেইল এবং WhatsApp নম্বর দিন
                </p>
              </div>
              <div className="space-y-1.5 text-left">
                <Label htmlFor="wz-email">আপনার ইমেইল দিন</Label>
                <Input
                  id="wz-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setTouched(true)}
                  placeholder="your@email.com"
                  className="h-14 rounded-2xl text-center"
                  aria-invalid={touched && !!emailError}
                />
                {touched && emailError ? <p className="text-center text-xs text-destructive">{emailError}</p> : null}
              </div>
              <div className="space-y-1.5 text-left">
                <Label htmlFor="wa">আপনার WhatsApp নম্বর দিন</Label>
                <Input
                  id="wa"
                  type="tel"
                  inputMode="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  onBlur={() => setTouched(true)}
                  placeholder="যেমন: 017XXXXXXXX"
                  className="h-14 rounded-2xl text-center"
                  aria-invalid={touched && !!phoneError}
                />
                {touched && phoneError ? <p className="text-center text-xs text-destructive">{phoneError}</p> : null}
              </div>
              {stockError ? (
                <p className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  {stockError}
                </p>
              ) : null}
              <Button
                className="wizard-gradient h-14 w-full rounded-full text-base font-bold text-white"
                disabled={!!stockError}
                onClick={() => {
                  setTouched(true);
                  if (!emailOk || phoneError) {
                    toast.error(emailError ?? phoneError ?? "তথ্যগুলো ঠিকভাবে দিন।");
                    return;
                  }
                  setStep(2);
                }}
              >
                এগিয়ে যান — প্রায় শেষ!
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="text-center">
                <h1 className="text-2xl font-extrabold">আপনার অর্ডার রেডি!</h1>
                <p className="mt-1 text-sm text-muted-foreground">সব ঠিক আছে তো? তাহলে পেমেন্টে যান!</p>
              </div>

              <div className="space-y-4 rounded-2xl border border-border bg-background/40 p-4">
                <div className="flex items-center gap-3">
                  <ProductImage src={product.image_url} alt={product.name} className="h-12 w-12 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">প্যাকেজ</p>
                    <p className="truncate font-bold">{product.name}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">পরিমাণ</span>
                  <div className="flex items-center gap-3">
                    <Button size="icon" variant="outline" className="h-10 w-10 rounded-xl" onClick={() => setQty((q) => Math.max(1, q - 1))}>
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-6 text-center font-bold">{qty}</span>
                    <Button size="icon" variant="outline" className="h-10 w-10 rounded-xl" onClick={() => setQty((q) => Math.min(20, q + 1))}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted-foreground">ইমেইল</span>
                  <span className="truncate text-sm">{email}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted-foreground">সাবটোটাল</span>
                  <span className="text-sm">{money(subtotal)}</span>
                </div>

                {/* coupon */}
                <div className="space-y-1.5 border-t border-border/60 pt-3">
                  <div className="flex gap-2">
                    <Input
                      value={coupon}
                      onChange={(e) => {
                        setCoupon(e.target.value.toUpperCase());
                        setCouponError(null);
                      }}
                      placeholder="কুপন কোড থাকলে দিন"
                      className="h-12 rounded-2xl"
                      disabled={!!applied}
                    />
                    {applied ? (
                      <Button
                        variant="outline"
                        className="h-12 rounded-2xl"
                        onClick={() => {
                          setApplied(null);
                          setCoupon("");
                        }}
                      >
                        বাতিল
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        className="h-12 rounded-2xl"
                        disabled={!coupon.trim() || couponMut.isPending}
                        onClick={() => couponMut.mutate()}
                      >
                        <TicketPercent className="h-4 w-4" /> {couponMut.isPending ? "…" : "প্রয়োগ"}
                      </Button>
                    )}
                  </div>
                  {couponError ? <p className="text-xs text-destructive">{couponError}</p> : null}
                  {bulkOff > 0 ? (
                    <p className="flex items-center justify-between text-xs font-semibold text-success">
                      <span>বাল্ক ডিসকাউন্ট</span>
                      <span>− {money(bulkOff)}</span>
                    </p>
                  ) : applied ? (
                    <p className="flex items-center justify-between text-xs font-semibold text-success">
                      <span>কুপন {applied.code}</span>
                      <span>− {money(discount)}</span>
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between border-t border-border/60 pt-3">
                  <span className="font-bold">সর্বমোট</span>
                  <span className="text-2xl font-extrabold text-primary">{money(total)}</span>
                </div>
              </div>

              <Button
                className="wizard-gradient h-14 w-full rounded-full text-base font-bold text-white"
                onClick={() => setStep(3)}
              >
                পেমেন্ট করুন — মাত্র ১ স্টেপ বাকি!
              </Button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="text-center">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-warning/15 text-warning">
                  <CreditCard className="h-7 w-7" />
                </span>
                <h1 className="mt-4 text-2xl font-extrabold">পেমেন্ট করুন</h1>
                <p className="mt-1 text-sm text-muted-foreground">মাত্র {money(total)} পাঠান — ডেলিভারি চলে আসবে!</p>
              </div>

              <div className="flex items-center justify-center gap-2 rounded-2xl border border-warning/40 bg-warning/5 py-3 text-sm">
                <Clock className="h-4 w-4 text-warning" />
                <span className="text-muted-foreground">বাকি সময়:</span>
                <span className="font-bold tabular-nums text-warning">{mmss}</span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {methods.map((m) => {
                  const on = method === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethod(m.id)}
                      aria-label={m.id === "eps" ? "Pay with EPS" : m.label}
                      className={`rounded-2xl border text-left transition-all ${
                         m.id === "eps" || m.id === "paykori" || m.id === "zinipay" || m.id === "quickcash" ? "overflow-hidden p-3 md:col-span-2" : "flex min-w-0 items-center gap-3 p-4"
                      } ${
                        on ? "border-warning bg-warning/10" : "border-border bg-background/40"
                      }`}
                    >
                       {m.id === "eps" || m.id === "paykori" || m.id === "zinipay" || m.id === "quickcash" ? (
                        <>
                          <img
                             src={m.id === "quickcash" ? quickcashCheckoutBanner.url : m.id === "zinipay" ? zinipayCheckoutBanner : m.id === "eps" ? epsCheckoutBanner.url : paykoriCheckoutBanner.url}
                             alt={m.id === "quickcash" ? "Pay with Quick Cash using bKash, Nagad, Rocket and Upay" : m.id === "zinipay" ? "Pay with ZiniPay using bKash and Nagad" : m.id === "eps" ? "Pay with EPS using cards, banks and mobile financial services" : "Pay with Pay Kori using bKash, Nagad, Rocket and more"}
                            loading="eager"
                            decoding="async"
                            className="h-auto w-full rounded-lg object-contain"
                          />
                          <span className="mt-2 block text-xs text-muted-foreground">
                             {m.id === "quickcash" ? "ইনস্ট্যান্ট — Quick Cash সিকিউর গেটওয়ে" : m.id === "zinipay" ? "ZiniPay সিকিউর গেটওয়ে" : m.id === "eps" ? "ইনস্ট্যান্ট — EPS সিকিউর গেটওয়ে" : "ইনস্ট্যান্ট — Pay Kori সিকিউর গেটওয়ে"} · পে {money(total)}
                          </span>
                        </>
                      ) : (
                        <>
                          <CryptoMethodLogo id={m.id} />
                          <span className="min-w-0 flex-1">
                            <CryptoMethodTitle id={m.id} label={m.label} />
                            <span className="block break-words text-xs text-muted-foreground">{m.hint}</span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-border bg-background/40 p-4 text-sm">
                <p className="inline-flex items-center gap-2 font-semibold text-success">
                  <span className="h-2 w-2 rounded-full bg-success" /> অটো পেমেন্ট চালু
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {isEps
                    ? `${money(total)} পে করুন। সিকিউর পেমেন্ট পেজে রিডাইরেক্ট হবেন।`
                    : `নিচের ঠিকানায় ঠিক ${total.toFixed(2)} USDT পাঠান — পেমেন্ট ব্লকচেইন/API থেকে অটো নিশ্চিত হবে।`}
                </p>
                {!isEps && (
                  <div className="mt-2 flex items-center gap-2 rounded-xl bg-muted/60 p-3">
                    <p className="min-w-0 flex-1 break-all font-mono text-xs">
                      {address || "এখনো সেট করা হয়নি — সাপোর্টে যোগাযোগ করুন"}
                    </p>
                    {address ? (
                      <button
                        type="button"
                        onClick={copyAddress}
                        aria-label="ঠিকানা কপি করুন"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background/60 text-muted-foreground transition hover:text-foreground"
                      >
                        {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
                      </button>
                    ) : null}
                  </div>
                )}
              </div>

              <Button
                className="wizard-gradient h-14 w-full rounded-full text-base font-bold text-white"
                disabled={epsMut.isPending || payLock.current}
                onClick={() => {
                  if (!isEps) return setStep(4);
                  if (payLock.current) return;
                  payLock.current = true;
                  epsMut.mutate();
                }}
              >
                {epsMut.isPending || payLock.current ? "পেমেন্ট খোলা হচ্ছে…" : "পেমেন্ট নিশ্চিত করুন"} <Zap className="h-4 w-4" />
              </Button>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="text-center">
                <h1 className="text-2xl font-extrabold">ট্রানজেকশন আইডি (ঐচ্ছিক)</h1>
                <p className="mt-1 text-sm text-muted-foreground">পেমেন্ট অটো ভেরিফাই হয়ে {email} এ ডেলিভারি যাবে। TXID দিলে দ্রুত নিশ্চিত হয়, না দিলেও অর্ডার জমা হবে।</p>
              </div>
              <Input
                value={txid}
                onChange={(e) => {
                  setTxid(e.target.value);
                  setSubmitError(null);
                }}
                placeholder="TXID / Binance order id (ঐচ্ছিক)"
                className="h-14 rounded-2xl text-center"
              />
              <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" /> অর্ডারটি যেকোনো সময় ট্র্যাক করতে পারবেন
              </p>
              {submitError ? (
                <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                  <p className="font-semibold">অর্ডারটি জমা হয়নি</p>
                  <p className="mt-1 text-xs">{submitError}</p>
                </div>
              ) : null}
              <Button
                className="wizard-gradient h-14 w-full rounded-full text-base font-bold text-white"
                disabled={orderMut.isPending || orderLock.current}
                onClick={() => {
                  if (orderLock.current) return;
                  orderLock.current = true;
                  orderMut.mutate(undefined, { onError: () => { orderLock.current = false; } });
                }}
              >
                {orderMut.isPending ? "অর্ডার জমা হচ্ছে…" : `অর্ডার সম্পন্ন করুন · ${money(total)}`}
              </Button>
            </div>
          )}
        </div>
      </section>
    </StoreShell>
  );
}
