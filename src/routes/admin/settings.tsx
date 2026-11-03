import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getBotSettings, saveBotSettings } from "@/lib/admin.functions";
import { AdminShell } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { SettingsHub, type HubSection } from "@/components/SettingsHub";
import { CurrencyRatesCard } from "@/components/CurrencyRatesCard";
import { BinanceSetupCard } from "@/components/BinanceSetupCard";
import { QorixApiKeyCard } from "@/components/QorixApiKeyCard";
import { EmailTemplatesCard } from "@/components/EmailTemplatesCard";
import { toast } from "sonner";
import { Coins, Mail, Percent, Wallet, Smartphone, KeyRound, ShieldCheck } from "lucide-react";
import { broadcastSiteUpdate } from "@/lib/site-refresh";
import { AdminSecurityCard } from "@/components/AdminSecurityCard";
import { PaykoriTestCard } from "@/components/PaykoriTestCard";
import { ZinipayTestCard } from "@/components/ZinipayTestCard";
import { QuickCashCard } from "@/components/QuickCashCard";
import { OxapayTestCard } from "@/components/OxapayTestCard";
import { ImageUploadField } from "@/components/ImageUploadField";
import { quickcashBannerUrl } from "@/lib/quickcash-image";

export const Route = createFileRoute("/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Store Admin" },
      { name: "description", content: "Pricing margin, currency, payment gateways and order emails for your store." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Settings — Store Admin" },
      { property: "og:description", content: "Pricing, currency, payment and email configuration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

type FieldDef = {
  key: string;
  label: string;
  hint?: string;
  type?: "text" | "textarea" | "switch" | "password" | "image";
  placeholder?: string;
};

type SectionDef = {
  id: string;
  title: string;
  description: string;
  icon: typeof Mail;
  fields: FieldDef[];
  extra?: "currency" | "binance" | "email-templates" | "qorix" | "admin-security" | "paykori" | "zinipay" | "oxapay" | "quickcash";
  extraPosition?: "before" | "after";
};

const SECTIONS: SectionDef[] = [
  {
    id: "supplier-api",
    title: "Product API key",
    description: "Supplier API key used to load products and deliver orders.",
    icon: KeyRound,
    fields: [],
    extra: "qorix" as const,
  },
  {
    id: "pricing",
    title: "Pricing",
    description: "Default markup applied to every supplier price.",
    icon: Percent,
    fields: [
      {
        key: "pricing_margin_percent",
        label: "Global margin (%)",
        hint: "Applied to products without a custom price.",
        placeholder: "50",
      },
      { key: "pricing_round_to", label: "Round prices to (BDT)", hint: "0 = no rounding.", placeholder: "0" },
    ],
  },
  {
    id: "currency",
    title: "Currency",
    description: "Default display currency and exchange rates against USD.",
    icon: Coins,
    fields: [],
    extra: "currency",
  },
  {
    id: "binance",
    title: "Binance Pay & USDT",
    description: "Auto-verify Binance Pay ID transfers and USDT deposits.",
    icon: Wallet,
    fields: [
      { key: "binance_enable_payid", label: "Accept Binance Pay ID", type: "switch" },
      { key: "binance_enable_crypto", label: "Accept USDT (BEP-20 / TRC-20)", type: "switch" },
      { key: "binance_pay", label: "Binance Pay ID", placeholder: "123456789" },
      { key: "usdt_bep20", label: "USDT address (BEP-20)", placeholder: "0x…" },
      { key: "usdt_trc20", label: "USDT address (TRC-20)", placeholder: "T…" },
      { key: "pay_instructions", label: "Checkout payment note", type: "textarea" },
    ],
    extra: "binance",
    extraPosition: "before",
  },
  {
    id: "eps",
    title: "EPS — Card / bKash / Nagad / Rocket",
    description: "EPS hosted checkout with automatic payment verification and instant delivery.",
    icon: Smartphone,
    fields: [
      { key: "eps_enabled", label: "Enable EPS checkout", type: "switch" },
      { key: "eps_username", label: "EPS user name", placeholder: "your merchant user name" },
      { key: "eps_password", label: "EPS password", type: "password", hint: "Stored server-side, never shown on the site." },
      { key: "eps_hash_key", label: "Hash key", type: "password", hint: "Used to sign every request (x-hash)." },
      { key: "eps_merchant_id", label: "Merchant ID", placeholder: "094980ee-xxxx-xxxx-xxxx" },
      { key: "eps_store_id", label: "Store ID", placeholder: "35b518f6-xxxx-xxxx-xxxx" },
      {
        key: "eps_secret_key",
        label: "IPN secret key",
        type: "password",
        hint: "Decrypts payment notifications. IPN URL: https://lovablecredit.com/api/public/eps/ipn",
      },
      { key: "eps_base", label: "API base URL", placeholder: "https://pgapi.eps.com.bd/v1" },
      {
        key: "eps_transaction_type_id",
        label: "Transaction type ID",
        placeholder: "1",
        hint: "Leave as 1 unless EPS asks you to change it.",
      },
      { key: "bdt_rate", label: "BDT per 1 USD", hint: "Used to charge the local amount.", placeholder: "129" },
    ],
  },
  {
    id: "paykori",
    title: "Pay Kori — bKash / Nagad",
    description: "Pay Kori hosted checkout with automatic verification and instant delivery.",
    icon: Smartphone,
    fields: [
      { key: "paykori_enabled", label: "Enable Pay Kori checkout", type: "switch" },
      {
        key: "paykori_api_key",
        label: "API key",
        type: "password",
        hint: "From the Pay Kori dashboard. Stored server-side. Webhook URL: https://lovablecredit.com/api/public/paykori/webhook",
      },
      { key: "paykori_base", label: "API base URL", placeholder: "https://checkout.paykori.online/api" },
    ],
    extra: "paykori",
  },
  {
    id: "zinipay",
    title: "ZiniPay — bKash / Nagad",
    description: "Hosted checkout with verified payments. Paste your API key below — it is stored in a locked server-only vault.",
    icon: Smartphone,
    fields: [{ key: "zinipay_enabled", label: "Enable ZiniPay checkout", type: "switch" }],
    extra: "zinipay",
  },
  {
    id: "quickcash",
    title: "Quick Cash — bKash / Nagad / Rocket / Upay",
    description: "QuickCash hosted checkout, verified with QuickCash before delivery. Save your keys below; off until you enable it.",
    icon: Smartphone,
    fields: [
      { key: "quickcash_enabled", label: "Enable Quick Cash checkout", type: "switch" },
      { key: "quickcash_checkout_banner", label: "Checkout payment image", type: "image", hint: "Upload an image, then press Save settings. Remove the custom image to restore the default." },
    ],
    extra: "quickcash",
  },
  {
    id: "oxapay",
    title: "OxaPay — Crypto (USDT, BTC, TRX…)",
    description: "Hosted crypto checkout priced in USD, verified with OxaPay before delivery. Off until you enable it.",
    icon: Wallet,
    fields: [{ key: "oxapay_enabled", label: "Enable OxaPay checkout", type: "switch" }],
    extra: "oxapay",
  },
  {
    id: "admin-security",
    title: "Admin security",
    description: "Two-factor sign-in and IP restrictions for the admin console.",
    icon: ShieldCheck,
    fields: [
      {
        key: "admin_allowed_ips",
        label: "Allowed admin IPs",
        type: "textarea",
        hint: "Comma or space separated. Empty = any IP can use the admin console. Add your current IP (shown below) before saving.",
      },
      {
        key: "admin_ip_recovery_email",
        label: "IP recovery email",
        hint: "Locked out by a changed IP? A one-time unlock link goes to this address (requested from /admin/unlock).",
        placeholder: "you@yourdomain.com",
      },
    ],
    extra: "admin-security",
  },
  {
    id: "email",
    title: "Email",
    description: "Sender identity, notifications and the messages customers receive.",
    icon: Mail,
    fields: [
      {
        key: "resend_api_key",
        label: "Resend API key",
        type: "password",
        hint: "Paste the key from resend.com → API Keys. Verify your own domain in Resend (SPF/DKIM/DMARC) so mail lands in the inbox.",
        placeholder: "re_…",
      },
      { key: "email_enabled", label: "Send order emails", type: "switch" },
      { key: "email_receipt_enabled", label: "Send order receipt to customer", type: "switch" },
      { key: "email_delivered_enabled", label: "Send delivery email to customer", type: "switch" },
      { key: "email_admin_notify_enabled", label: "Notify admin about new orders", type: "switch" },
      { key: "email_cancelled_enabled", label: "Send cancellation email to customer", type: "switch" },
      { key: "email_from_name", label: "From name", placeholder: "Lovable Credit" },
      { key: "email_from_address", label: "From address", placeholder: "orders@yourdomain.com" },
      { key: "email_reply_to", label: "Reply-to address", placeholder: "support@yourdomain.com" },
      { key: "email_admin_notify", label: "Admin notification address", placeholder: "you@yourdomain.com" },
    ],
    extra: "email-templates",
  },
];

function SettingsPage() {
  const qc = useQueryClient();
  const fetchSettings = useServerFn(getBotSettings);
  const save = useServerFn(saveBotSettings);
  const { data } = useQuery({ queryKey: ["admin-settings"], queryFn: () => fetchSettings() });

  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [testNonce, setTestNonce] = useState(0);

  useEffect(() => {
    if (data) setValues(data);
  }, [data]);

  const set = (key: string, value: string) => setValues((p) => ({ ...p, [key]: value }));

  async function submit() {
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      for (const section of SECTIONS) for (const f of section.fields) payload[f.key] = values[f.key] ?? "";
      await save({ data: { values: payload } });
      toast.success("Settings saved");
      setTestNonce((n) => n + 1);
      broadcastSiteUpdate();
      void qc.invalidateQueries({ queryKey: ["store-pay"] });
      void qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  function extraFor(kind: SectionDef["extra"]) {
    if (kind === "currency") return <CurrencyRatesCard />;
    if (kind === "qorix") return <QorixApiKeyCard />;
    if (kind === "binance") return <BinanceSetupCard />;
    if (kind === "email-templates") return <EmailTemplatesCard />;
    if (kind === "paykori") return <PaykoriTestCard nonce={testNonce} />;
    if (kind === "zinipay") return <ZinipayTestCard nonce={testNonce} />;
    if (kind === "oxapay") return <OxapayTestCard nonce={testNonce} />;
    if (kind === "quickcash") return <QuickCashCard nonce={testNonce} />;
    if (kind === "admin-security") return <AdminSecurityCard values={values} set={set} />;
    return null;
  }

  const sections: HubSection[] = SECTIONS.map((s) => ({
    id: s.id,
    title: s.title,
    description: s.description,
    icon: s.icon,
    render: () => (
      <div className="space-y-5">
        {s.extraPosition === "before" && extraFor(s.extra)}
        {s.fields.length > 0 && (
          <div className="space-y-4">
            {s.fields.map((f) =>
              f.type === "switch" ? (
                <div
                  key={f.key}
                  className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2"
                >
                  <Label htmlFor={f.key}>{f.label}</Label>
                  <Switch
                    id={f.key}
                    checked={values[f.key] === "1"}
                    onCheckedChange={(v) => set(f.key, v ? "1" : "0")}
                  />
                </div>
              ) : (
                <div key={f.key} className="space-y-1.5">
                  <Label htmlFor={f.key}>{f.label}</Label>
                  {f.type === "image" ? (
                    <div className="space-y-3">
                      <ImageUploadField value={values[f.key] ?? ""} onChange={(url) => set(f.key, url)} />
                      <img src={values[f.key] || quickcashBannerUrl} alt="QuickCash checkout payment image" className="h-auto w-full rounded-lg border border-border object-contain" />
                      <a href={values[f.key] || quickcashBannerUrl} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Open payment image</a>
                    </div>
                  ) : f.type === "textarea" ? (
                    <Textarea
                      id={f.key}
                      rows={4}
                      value={values[f.key] ?? ""}
                      placeholder={f.placeholder ?? ""}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                  ) : (
                    <Input
                      id={f.key}
                      type={f.type === "password" ? "password" : "text"}
                      value={values[f.key] ?? ""}
                      placeholder={f.placeholder ?? ""}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                  )}
                  {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
                </div>
              ),
            )}
          </div>
        )}
        {s.extraPosition !== "before" && extraFor(s.extra)}
      </div>
    ),
  }));

  return (
    <AdminShell
      title="Settings"
      subtitle="Pricing, currency, payments and email configuration"
      actions={
        <Button size="sm" onClick={submit} disabled={saving}>
          {saving ? "Saving…" : "Save settings"}
        </Button>
      }
    >
      <SettingsHub sections={sections} />
    </AdminShell>
  );
}
