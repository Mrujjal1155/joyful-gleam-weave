/**
 * Order email side effects. Every function is best-effort: it logs and returns,
 * never throws, so checkout and fulfilment are never blocked by email.
 */
import { getEmailConfig, sendResendEmail, siteBaseUrl } from "./resend.server";
import {
  METHOD_LABEL,
  adminNewOrderEmail,
  orderCancelledEmail,
  orderDeliveredEmail,
  orderReceiptEmail,
} from "./templates";
import { buildInvoicePdfBase64 } from "./pdf.server";

export interface OrderEmailInput {
  orderNo: string;
  productName: string;
  quantity: number;
  total: number;
  customerName: string;
  customerEmail: string;
  paymentMethod: string;
  txid: string;
  status?: string;
  productId?: string;
  unitPrice?: number;
  discount?: number;
  couponCode?: string;
  note?: string;
  placedAt?: string;
}

function trackUrl(orderNo: string, email: string) {
  return `${siteBaseUrl()}/order/confirmation?order=${encodeURIComponent(orderNo)}&email=${encodeURIComponent(email)}`;
}

function money(n: number) {
  return `$${Number(n || 0).toFixed(2)}`;
}

function stamp(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

/** Receipt to the customer + notification to the admin address. */
export async function sendNewOrderEmails(o: OrderEmailInput): Promise<void> {
  try {
    const cfg = await getEmailConfig();
    const brand = { siteName: cfg.siteName, logoUrl: cfg.logoUrl };

    if (o.customerEmail) {
      const tpl = orderReceiptEmail({
        ...brand,
        customerName: o.customerName,
        orderNo: o.orderNo,
        productName: o.productName,
        quantity: o.quantity,
        total: o.total,
        paymentMethod: o.paymentMethod,
        txid: o.txid,
        trackUrl: trackUrl(o.orderNo, o.customerEmail),
      });
      await sendResendEmail({
        to: o.customerEmail,
        subject: tpl.subject,
        html: tpl.html,
        text: tpl.text,
        kind: "order_receipt",
        tags: [{ name: "type", value: "order_receipt" }],
      });
    }

    if (cfg.notifyEmail) {
      const tpl = adminNewOrderEmail({
        ...brand,
        orderNo: o.orderNo,
        productId: o.productId ?? "",
        unitPrice: o.unitPrice ?? o.total / Math.max(1, o.quantity),
        discount: o.discount ?? 0,
        couponCode: o.couponCode ?? "",
        placedAt: stamp(o.placedAt),
        note: o.note ?? "",
        productName: o.productName,
        quantity: o.quantity,
        total: o.total,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        paymentMethod: o.paymentMethod,
        txid: o.txid,
        status: o.status ?? "pending",
        adminUrl: `${siteBaseUrl()}/admin/orders`,
      });
      await sendResendEmail({
        to: cfg.notifyEmail,
        subject: tpl.subject,
        html: tpl.html,
        text: tpl.text,
        kind: "admin_notify",
        tags: [{ name: "type", value: "admin_new_order" }],
      });
    }
  } catch (e) {
    console.error("[email] new order emails failed:", e);
  }
}

/** Delivery email with the fulfilled content + a generated PDF invoice. */
export async function sendDeliveredEmail(
  o: OrderEmailInput & { delivery: unknown },
): Promise<void> {
  try {
    if (!o.customerEmail) return;
    const cfg = await getEmailConfig();
    const delivery =
      typeof o.delivery === "string" ? o.delivery : JSON.stringify(o.delivery ?? "", null, 2);
    const tpl = orderDeliveredEmail({
      siteName: cfg.siteName,
      logoUrl: cfg.logoUrl,
      customerName: o.customerName,
      orderNo: o.orderNo,
      productId: o.productId ?? "",
      productName: o.productName,
      quantity: o.quantity,
      total: o.total,
      paymentMethod: o.paymentMethod,
      txid: o.txid,
      delivery,
      trackUrl: trackUrl(o.orderNo, o.customerEmail),
    });

    let attachments;
    try {
      const pdf = buildInvoicePdfBase64({
        siteName: cfg.siteName,
        orderNo: o.orderNo,
        date: stamp(o.placedAt),
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        lines: [
          { label: "Product", value: o.productName },
          { label: "Product ID", value: o.productId || "-" },
          { label: "Quantity", value: String(o.quantity) },
          {
            label: "Unit price",
            value: money(o.unitPrice ?? o.total / Math.max(1, o.quantity)),
          },
          ...(o.discount ? [{ label: "Discount", value: `- ${money(o.discount)}` }] : []),
          ...(o.couponCode ? [{ label: "Coupon", value: o.couponCode }] : []),
          {
            label: "Payment method",
            value: METHOD_LABEL[o.paymentMethod] ?? o.paymentMethod ?? "-",
          },
          { label: "Payment reference", value: o.txid || "-" },
          { label: "Status", value: "Completed" },
        ],
        total: money(o.total),
        delivery,
      });
      attachments = [
        {
          filename: `invoice-${o.orderNo}.pdf`,
          content: pdf,
          contentType: "application/pdf",
        },
      ];
    } catch (e) {
      console.error("[email] invoice pdf failed:", e);
    }

    await sendResendEmail({
      to: o.customerEmail,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      kind: "order_delivered",
      attachments,
      tags: [{ name: "type", value: "order_delivered" }],
    });
  } catch (e) {
    console.error("[email] delivered email failed:", e);
  }
}

/** Cancellation notice to the customer. */
export async function sendCancelledEmail(o: OrderEmailInput & { reason?: string }): Promise<void> {
  try {
    if (!o.customerEmail) return;
    const cfg = await getEmailConfig();
    const tpl = orderCancelledEmail({
      siteName: cfg.siteName,
      logoUrl: cfg.logoUrl,
      customerName: o.customerName,
      orderNo: o.orderNo,
      productName: o.productName,
      quantity: o.quantity,
      total: o.total,
      reason: o.reason ?? "",
      supportUrl: `${siteBaseUrl()}/track?order=${encodeURIComponent(o.orderNo)}`,
    });
    await sendResendEmail({
      to: o.customerEmail,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      kind: "order_cancelled",
      tags: [{ name: "type", value: "order_cancelled" }],
    });
  } catch (e) {
    console.error("[email] cancelled email failed:", e);
  }
}
