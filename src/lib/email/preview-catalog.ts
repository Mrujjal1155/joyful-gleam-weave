/**
 * Catalogue of every email this store sends. Client-safe metadata only, so the
 * admin panel can list them and ask the server for a rendered preview.
 */

export type EmailTemplateId =
  | "order_receipt"
  | "order_delivered"
  | "order_cancelled"
  | "admin_new_order"
  | "test";

export interface EmailTemplateMeta {
  id: EmailTemplateId;
  label: string;
  recipient: string;
  trigger: string;
  contains: string;
  /** bot_settings toggle key that switches this email on/off (if any). */
  toggleKey?: string;
}

export const EMAIL_TEMPLATE_CATALOG: EmailTemplateMeta[] = [
  {
    id: "order_receipt",
    label: "Order receipt",
    recipient: "Customer",
    trigger: "Right after an order is placed at checkout",
    contains: "Order number, product, quantity, total, payment method & reference, status and the order link",
    toggleKey: "email_receipt_enabled",
  },
  {
    id: "order_delivered",
    label: "Order delivered",
    recipient: "Customer",
    trigger: "Payment is verified and the product is delivered",
    contains: "Order summary, the delivered account / key credentials and a PDF invoice attachment",
    toggleKey: "email_delivered_enabled",
  },
  {
    id: "order_cancelled",
    label: "Order cancelled",
    recipient: "Customer",
    trigger: "You set an order to “cancelled” in Admin → Orders",
    contains: "Order summary, cancelled status, the reason (order note) and a support link",
    toggleKey: "email_cancelled_enabled",
  },
  {
    id: "admin_new_order",
    label: "New order — admin notification",
    recipient: "Admin notification address",
    trigger: "A new order arrives on the store",
    contains: "Order ID, product ID, customer, quantity, unit price, discount/coupon, total, payment method, TXID, status and a link to the admin orders page",
    toggleKey: "email_admin_notify_enabled",
  },
  {
    id: "test",
    label: "Delivery test",
    recipient: "Any address you enter",
    trigger: "You press “Send test email” in Email settings",
    contains: "Confirmation that the API key, sender domain and SPF/DKIM records work",
  },
];
