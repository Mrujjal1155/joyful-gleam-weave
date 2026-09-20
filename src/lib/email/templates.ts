/**
 * Pure HTML email templates (inline styles only, no external CSS/scripts).
 * Each builder returns { subject, html, text } for the Resend helper.
 */

const BRAND = "#8B2BFF";
const MUTED = "#6b7280";
const BORDER = "#e5e7eb";

function esc(t: unknown): string {
  return String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function money(n: number): string {
  return `$${Number(n || 0).toFixed(2)}`;
}

function header(logoUrl?: string): string {
  if (!logoUrl) return "";
  return `<tr><td align="center" style="background:#ffffff;padding:24px 28px 18px 28px;border-bottom:1px solid ${BORDER};">
    <img src="${esc(logoUrl)}" alt="" width="132" style="display:block;border:0;outline:none;width:132px;max-width:60%;height:auto;" />
  </td></tr>`;
}

function shell(inner: string, siteName: string, logoUrl?: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;border:1px solid ${BORDER};border-radius:14px;overflow:hidden;">
        ${header(logoUrl)}
        <tr><td style="padding:28px 28px 8px 28px;">${inner}</td></tr>
        <tr><td style="padding:8px 28px 24px 28px;">
          <p style="margin:0;font-size:12px;color:${MUTED};line-height:1.5;">This is a service email from ${esc(siteName)}. You received it because of an order you placed.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function btn(href: string, label: string): string {
  return `<a href="${esc(href)}" style="display:inline-block;background:${BRAND};color:#ffffff;font-weight:600;text-decoration:none;padding:12px 22px;border-radius:9px;font-size:14px;">${esc(label)}</a>`;
}

function row(label: string, value: string): string {
  return `<tr><td style="padding:8px 0;border-bottom:1px solid ${BORDER};font-size:14px;color:${MUTED};">${esc(label)}</td><td style="padding:8px 0;border-bottom:1px solid ${BORDER};font-size:14px;color:#111827;font-weight:600;text-align:right;">${esc(value)}</td></tr>`;
}

export const METHOD_LABEL: Record<string, string> = {
  binance: "Binance Pay",
  usdt_bep20: "USDT (BEP-20)",
  usdt_trc20: "USDT (TRC-20)",
  eps: "EPS (Card / bKash / Nagad / Rocket)",
};

export interface OrderReceiptData {
  siteName: string;
  logoUrl?: string;
  customerName: string;
  orderNo: string;
  productName: string;
  quantity: number;
  total: number;
  paymentMethod: string;
  txid: string;
  trackUrl: string;
}

export function orderReceiptEmail(d: OrderReceiptData) {
  const subject = `Order ${d.orderNo} received — ${d.siteName}`;
  const inner = `
    <h1 style="margin:0 0 4px;font-size:22px;font-weight:700;">Thanks for your order${d.customerName ? `, ${esc(d.customerName)}` : ""}!</h1>
    <p style="margin:0 0 18px;font-size:14px;color:${MUTED};">We received your order. As soon as the payment is verified, your delivery is released automatically.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
      ${row("Order number", d.orderNo)}
      ${row("Product", d.productName)}
      ${row("Quantity", String(d.quantity))}
      ${row("Total", money(d.total))}
      ${row("Payment method", METHOD_LABEL[d.paymentMethod] ?? d.paymentMethod)}
      ${row("Payment reference", d.txid || "—")}
      ${row("Status", "Pending verification")}
    </table>
    ${btn(d.trackUrl, "View my order")}`;
  return {
    subject,
    html: shell(inner, d.siteName, d.logoUrl),
    text: `Order ${d.orderNo} received. ${d.quantity}x ${d.productName} — ${money(d.total)}. View: ${d.trackUrl}`,
  };
}

export interface OrderDeliveredData {
  siteName: string;
  logoUrl?: string;
  customerName: string;
  orderNo: string;
  productId?: string;
  productName: string;
  quantity: number;
  total: number;
  paymentMethod?: string;
  txid?: string;
  delivery: string;
  trackUrl: string;
}

export function orderDeliveredEmail(d: OrderDeliveredData) {
  const subject = `Your order ${d.orderNo} is delivered — ${d.siteName}`;
  const inner = `
    <h1 style="margin:0 0 4px;font-size:22px;font-weight:700;">Your order is ready 🎉</h1>
    <p style="margin:0 0 18px;font-size:14px;color:${MUTED};">Payment confirmed and the product below has been delivered.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;">
      ${row("Order number", d.orderNo)}
      ${row("Product", d.productName)}
      ${row("Quantity", String(d.quantity))}
      ${row("Total paid", money(d.total))}
      ${d.paymentMethod ? row("Payment method", METHOD_LABEL[d.paymentMethod] ?? d.paymentMethod) : ""}
      ${d.txid ? row("Payment reference", d.txid) : ""}
    </table>
    ${
      d.delivery
        ? `<p style="margin:0 0 8px;font-size:14px;font-weight:600;">Your delivery</p>
    <pre style="margin:0 0 18px;padding:14px;background:#f9fafb;border:1px solid ${BORDER};border-radius:10px;font-size:13px;white-space:pre-wrap;word-break:break-word;">${esc(d.delivery)}</pre>`
        : ""
    }
    ${btn(d.trackUrl, "Open my order")}
    <p style="margin:18px 0 0;font-size:12px;color:${MUTED};">A PDF invoice with these details is attached to this email.</p>`;
  return {
    subject,
    html: shell(inner, d.siteName, d.logoUrl),
    text: `Order ${d.orderNo} delivered.\n${d.delivery}\n${d.trackUrl}`,
  };
}

export interface AdminNewOrderData {
  siteName: string;
  logoUrl?: string;
  orderNo: string;
  productId?: string;
  unitPrice?: number;
  discount?: number;
  couponCode?: string;
  placedAt?: string;
  note?: string;
  productName: string;
  quantity: number;
  total: number;
  customerName: string;
  customerEmail: string;
  paymentMethod: string;
  txid: string;
  status: string;
  adminUrl: string;
}

export function adminNewOrderEmail(d: AdminNewOrderData) {
  const subject = `🔔 New order ${d.orderNo} — ${money(d.total)}`;
  const inner = `
    <h1 style="margin:0 0 4px;font-size:20px;font-weight:700;">New website order</h1>
    <p style="margin:0 0 18px;font-size:14px;color:${MUTED};">A new order has arrived on your store.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
      ${row("Order ID", d.orderNo)}
      ${row("Placed at", d.placedAt || new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC")}
      ${row("Customer", d.customerName || "—")}
      ${row("Email", d.customerEmail)}
      ${row("Product", d.productName)}
      ${row("Product ID", d.productId || "—")}
      ${row("Quantity", String(d.quantity))}
      ${typeof d.unitPrice === "number" ? row("Unit price", money(d.unitPrice)) : ""}
      ${d.discount ? row("Discount", `- ${money(d.discount)}`) : ""}
      ${d.couponCode ? row("Coupon", d.couponCode) : ""}
      ${row("Total", money(d.total))}
      ${row("Payment method", METHOD_LABEL[d.paymentMethod] ?? d.paymentMethod)}
      ${row("Payment reference / TXID", d.txid || "—")}
      ${row("Status", d.status)}
      ${d.note ? row("Customer note", d.note) : ""}
    </table>
    ${btn(d.adminUrl, "Review in admin")}`;
  return {
    subject,
    html: shell(inner, d.siteName, d.logoUrl),
    text: `New order ${d.orderNo}: ${d.quantity}x ${d.productName} = ${money(d.total)} from ${d.customerName} (${d.customerEmail}). Review: ${d.adminUrl}`,
  };
}

export interface OrderCancelledData {
  siteName: string;
  logoUrl?: string;
  customerName: string;
  orderNo: string;
  productName: string;
  quantity: number;
  total: number;
  reason?: string;
  supportUrl: string;
}

export function orderCancelledEmail(d: OrderCancelledData) {
  const subject = `Order ${d.orderNo} cancelled — ${d.siteName}`;
  const inner = `
    <h1 style="margin:0 0 4px;font-size:22px;font-weight:700;">Your order was cancelled</h1>
    <p style="margin:0 0 18px;font-size:14px;color:${MUTED};">Order ${esc(d.orderNo)} has been cancelled. If you already paid, our team will arrange a refund.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
      ${row("Order number", d.orderNo)}
      ${row("Product", d.productName)}
      ${row("Quantity", String(d.quantity))}
      ${row("Order total", money(d.total))}
      ${row("Status", "Cancelled")}
      ${d.reason ? row("Reason", d.reason) : ""}
    </table>
    ${btn(d.supportUrl, "Contact support")}`;
  return {
    subject,
    html: shell(inner, d.siteName, d.logoUrl),
    text: `Order ${d.orderNo} was cancelled. ${d.reason ?? ""} Support: ${d.supportUrl}`,
  };
}

export interface TestEmailData {
  siteName: string;
  logoUrl?: string;
}

export function testEmail(d: TestEmailData) {
  const when = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";
  const inner = `
    <h1 style="margin:0 0 12px 0;font-size:20px;">Email delivery is working ✅</h1>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;">This test message from the ${esc(d.siteName)} admin panel confirms that your Resend key, sender domain and DNS records (SPF / DKIM) are set up correctly.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px 0;">
      ${row("Sent at", when)}
      ${row("Source", "Admin → Settings → Email")}
    </table>
    <p style="margin:0;font-size:13px;color:${MUTED};line-height:1.6;">If this landed in spam, re-check the SPF, DKIM and DMARC records of your sending domain.</p>`;
  return {
    subject: `${d.siteName} — test email`,
    html: shell(inner, d.siteName, d.logoUrl),
    text: `Email delivery is working. Sent at ${when}.`,
  };
}
