import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Check, CheckCircle2, Copy, CreditCard, KeyRound, Loader2, Mail, MousePointer2, PackageCheck, Pause, Play, RotateCcw, ShoppingBag, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CryptoMethodLogo } from "@/components/CryptoMethodLogo";
import { getStorePayInfo, listStorefront } from "@/lib/store.functions";
import { useT } from "@/lib/i18n";
import epsBanner from "@/assets/eps-checkout-banner.png.asset.json";
import paykoriBanner from "@/assets/paykori-checkout-banner.png.asset.json";
import zinipayBanner from "@/assets/zinipay-checkout-banner.jpg";

const steps = [
  { label: "Select product", icon: ShoppingBag },
  { label: "Choose payment", icon: CreditCard },
  { label: "Payment complete", icon: ShieldCheck },
  { label: "Automatic delivery", icon: PackageCheck },
];

/** An illustrative checkout, isolated from real order/payment mutations. */
export function HowToOrder() {
  const t = useT();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [selectedGateway, setSelectedGateway] = useState("eps");
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const fetchProducts = useServerFn(listStorefront);
  const fetchPay = useServerFn(getStorePayInfo);
  const { data: store } = useQuery({ queryKey: ["storefront"], queryFn: () => fetchProducts() });
  const { data: pay } = useQuery({ queryKey: ["how-to-order-pay-info"], queryFn: () => fetchPay(), staleTime: 60_000 });
  const products = (store?.products ?? []).slice(0, 3);
  const product = products.find((p) => p.id === selectedProduct) ?? products[0];
  const gateways = [
    { id: "eps", label: "EPS", banner: epsBanner.url, enabled: pay?.eps_enabled },
    { id: "paykori", label: "Pay Kori", banner: paykoriBanner.url, enabled: pay?.paykori_enabled },
    { id: "zinipay", label: "ZiniPay", banner: zinipayBanner, enabled: pay?.zinipay_enabled },
    { id: "quickcash", label: "Quick Cash", banner: null, enabled: pay?.quickcash_enabled },
    { id: "oxapay", label: "OxaPay", banner: null, enabled: pay?.oxapay_enabled },
    { id: "binance", label: "Binance Pay", banner: null, enabled: pay?.binance_pay_enabled },
    { id: "usdt_bep20", label: "USDT BEP20", banner: null, enabled: pay?.crypto_enabled && !!pay.usdt_bep20_address },
    { id: "usdt_trc20", label: "USDT TRC20", banner: null, enabled: pay?.crypto_enabled && !!pay.usdt_trc20_address },
  ].filter((g) => g.enabled);
  const gateway = gateways.find((g) => g.id === selectedGateway) ?? gateways[0];

  useEffect(() => {
    if (!playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setStep((s) => (s + 1) % steps.length), 4500);
    return () => window.clearInterval(timer);
  }, [playing, step]);

  const goTo = (s: number) => { setStep(s); setPlaying(false); };
  return (
    <section aria-labelledby="how-to-order-title" className="min-w-0 lg:sticky lg:top-28">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-primary"><PackageCheck className="size-4" />{t("How to order")}</span>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" title={t(playing ? "Pause" : "Play")} aria-label={t(playing ? "Pause animation" : "Play animation")} onClick={() => setPlaying((p) => !p)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</Button>
          <Button variant="ghost" size="icon" title={t("Replay")} aria-label={t("Replay animation")} onClick={() => { setStep(0); setPlaying(true); }}><RotateCcw className="size-4" /></Button>
        </div>
      </div>
      <h2 id="how-to-order-title" className="mt-4 text-3xl font-extrabold sm:text-4xl">{t("Your order.")} <span className="text-primary">{t("On autopilot.")}</span></h2>
      <ol className="my-6 grid grid-cols-4 gap-2">
        {steps.map(({ label, icon: Icon }, i) => (
          <li key={label} className="min-w-0">
            <Button variant="ghost" aria-label={t(label)} aria-current={step === i ? "step" : undefined} onClick={() => goTo(i)} className={`h-auto w-full flex-col gap-2 rounded-lg px-1 py-3 ${step === i ? "bg-primary/10 text-primary" : step > i ? "text-success" : "text-muted-foreground"}`}>
              <span className={`flex size-8 items-center justify-center rounded-full border ${step === i ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{step > i ? <Check className="size-4" /> : <Icon className="size-4" />}</span>
              <span className="min-h-8 w-full whitespace-normal break-words text-center text-[11px] leading-4">{t(label)}</span>
            </Button>
          </li>
        ))}
      </ol>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-2"><ShieldCheck className="size-3.5 text-success" /> Lovable Credit</span>
          <span>{t("Order preview")}</span>
        </div>
        <div className="relative min-h-[340px] p-4 sm:p-5">
          <div key={step} className="order-demo-enter">
            {step === 0 && <>
              <p className="mb-4 text-sm font-semibold">{t("Select product")}</p>
              <div className="space-y-2">
                {products.length ? products.map((p) => <Button key={p.id} variant="outline" onClick={() => { setSelectedProduct(p.id); setPlaying(false); }} className={`h-auto min-h-16 w-full justify-start gap-3 whitespace-normal p-3 text-left ${product?.id === p.id ? "border-primary bg-primary/5" : ""}`}>
                  {p.image_url ? <img src={p.image_url} alt={p.name} className="size-10 shrink-0 rounded-md object-cover" /> : <ShoppingBag className="size-10 shrink-0 text-primary" />}
                  <span className="min-w-0 flex-1 break-words text-xs leading-5">{p.name}</span>
                  {product?.id === p.id && <CheckCircle2 className="size-4 shrink-0 text-primary" />}
                </Button>) : <div className="flex h-48 items-center justify-center text-muted-foreground"><Loader2 className="size-5 animate-spin" /></div>}
              </div>
              <Button className="mt-4 w-full" onClick={() => goTo(1)}>{t("Next")} <ArrowRight className="size-4" /></Button>
              <MousePointer2 aria-hidden className="order-demo-pointer pointer-events-none absolute bottom-8 right-12 size-6 fill-foreground text-background" />
            </>}
            {step === 1 && <>
              <p className="mb-4 text-sm font-semibold">{t("Choose payment")}</p>
              <div className="grid grid-cols-2 gap-2">
                {gateways.map((g) => <Button key={g.id} variant="outline" onClick={() => { setSelectedGateway(g.id); setPlaying(false); }} className={`relative h-[72px] min-w-0 flex-col gap-1 overflow-hidden p-2 ${gateway?.id === g.id ? "border-primary bg-primary/5" : ""}`} aria-label={g.label} aria-pressed={gateway?.id === g.id}>
                  {g.banner ? <img src={g.banner} alt={g.label} className="h-10 w-full object-contain" /> : <span className="flex items-center gap-2"><span className="scale-75"><CryptoMethodLogo id={g.id} /></span><span className="whitespace-normal text-[11px]">{g.label}</span></span>}
                  {gateway?.id === g.id && <CheckCircle2 className="absolute right-1 top-1 size-3 text-primary" />}
                </Button>)}
              </div>
              {!gateways.length && <p className="py-12 text-center text-sm text-muted-foreground">{t(pay ? "Payment methods currently unavailable" : "Loading payment methods…")}</p>}
              <Button disabled={!gateway} className="mt-4 w-full" onClick={() => goTo(2)}><ShieldCheck className="size-4" />{t("Complete payment")}</Button>
            </>}
            {step === 2 && <div className="flex min-h-[295px] flex-col items-center justify-center text-center">
              <div className="order-demo-success mb-5 flex size-20 items-center justify-center rounded-full border border-success/30 bg-success/10 text-success"><CheckCircle2 className="size-10" /></div>
              <h3 className="text-xl font-bold text-success">{t("Payment complete")}</h3>
              {gateway && <p className="mt-2 text-sm text-muted-foreground">{gateway.label}</p>}
              <div className="mt-6 flex items-center gap-2 text-sm text-primary"><Loader2 className="size-4 animate-spin" />{t("Generating account…")}</div>
              <Button variant="ghost" className="mt-4" onClick={() => goTo(3)}>{t("View delivery")}<ArrowRight className="size-4" /></Button>
            </div>}
            {step === 3 && <>
              <div className="mb-4 flex items-center gap-2 text-success"><PackageCheck className="size-5" /><h3 className="text-base font-bold">{t("Account delivered")}</h3></div>
              {product && <p className="mb-5 break-words text-sm font-semibold text-primary">{product.name}</p>}
              <dl className="divide-y divide-border rounded-md border border-border bg-muted/40 px-3">
                <div className="py-3"><dt className="mb-1 text-xs text-muted-foreground">{t("Email")}</dt><dd className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 break-all">demo@example.com</span><Mail className="size-4 shrink-0 text-muted-foreground" /></dd></div>
                <div className="py-3"><dt className="mb-1 text-xs text-muted-foreground">{t("Password")}</dt><dd className="flex items-center justify-between text-sm"><span>••••••••••••</span><KeyRound className="size-4 text-muted-foreground" /></dd></div>
              </dl>
              <div className="mt-4 flex items-center gap-2 text-xs text-success"><CheckCircle2 className="size-4" />{t("Delivery complete")}</div>
              <p className="mt-4 text-xs text-muted-foreground">{t("Demo account")}</p>
            </>}
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1" aria-hidden>{steps.map((s, i) => <div key={s.label} className={`h-1 overflow-hidden rounded-full ${i < step ? "bg-success" : "bg-muted"}`}>{i === step && <div key={`${step}-${playing}`} className={`h-full bg-primary ${playing ? "order-demo-progress" : "w-1/2"}`} />}</div>)}</div>
    </section>
  );
}
