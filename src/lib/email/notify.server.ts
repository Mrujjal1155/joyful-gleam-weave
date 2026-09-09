/**
 * Order email side effects. Every function is best-effort: it logs and returns,
 * never throws, so checkout and fulfilment are never blocked by email.
 */
import { getEmailConfig, sendResendEmail, siteBaseUrl } from "./resend.server";
import { adminNewOrderEmail, orderDeliveredEmail, orderReceiptEmail } from "./templates";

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
}

function trackUrl(orderNo: string, email: string) {
  return `${siteBaseUrl()}/order/confirmation?order=${encodeURIComponent(orderNo)}&email=${encodeURIComponent(email)}`;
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

/** Delivery email with the fulfilled content. */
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
      productName: o.productName,
      quantity: o.quantity,
      total: o.total,
      delivery: delivery === "null" ? "" : delivery,
      trackUrl: trackUrl(o.orderNo, o.customerEmail),
    });
    await sendResendEmail({
      to: o.customerEmail,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
      kind: "order_delivered",
      tags: [{ name: "type", value: "order_delivered" }],
    });
  } catch (e) {
    console.error("[email] delivered email failed:", e);
  }
}
