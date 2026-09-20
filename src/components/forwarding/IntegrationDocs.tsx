import { AdminPanel } from "@/components/AdminShell";

const BASE = "https://lovablecredit.com";

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-secondary p-3 text-xs leading-relaxed">
      <code>{children}</code>
    </pre>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/70 p-4">
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
          {n}
        </span>
        <h4 className="font-bold">{title}</h4>
      </div>
      <div className="mt-3 space-y-3 text-sm text-muted-foreground">{children}</div>
    </div>
  );
}

/** Integration guide shown to the admin so any external site can be connected. */
export function IntegrationDocs() {
  return (
    <AdminPanel title="Integration guide — connect another website">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Base URL: <span className="font-mono text-foreground">{BASE}</span> · All requests must use HTTPS. Your site
          never talks to EPS and never receives EPS credentials — it only calls this gateway.
        </p>

        <Step n={1} title="Register the website above">
          <p>
            Add a name, a website code (e.g. <span className="font-mono">STORE_A</span>), the domain and the webhook URL
            of your site. You then receive three values <b>once</b>: API key, API secret and webhook secret. Store them
            as server-side environment variables — never in browser JavaScript.
          </p>
        </Step>

        <Step n={2} title="Create a payment (server-side)">
          <p>
            <span className="font-mono">POST {BASE}/api/payment/forward</span>
          </p>
          <p>Headers:</p>
          <Code>{`x-api-key:    <API key>
x-timestamp:  <unix seconds, max 5 minutes old>
x-signature:  hex HMAC-SHA256( API secret , "<x-timestamp>." + <raw JSON body> )
content-type: application/json`}</Code>
          <p>Body:</p>
          <Code>{`{
  "website_code": "STORE_A",
  "order_id": "YOUR-ORDER-123",
  "amount": 1500.00,
  "customer_name": "Rahim Uddin",
  "customer_email": "rahim@example.com",
  "customer_phone": "01700000000",
  "product_name": "Pro plan"
}`}</Code>
          <p>Response:</p>
          <Code>{`{
  "success": true,
  "payment_id": "uuid",
  "central_payment_id": "GP-20260920-A1B2C3D4",
  "order_id": "YOUR-ORDER-123",
  "merchant_transaction_id": "GP-20260920-A1B2C3D4",
  "amount": 1500,
  "currency": "BDT",
  "status": "INITIALIZED",
  "payment_url": "https://pg.eps.com.bd/PG?data=..."
}`}</Code>
          <p>
            Save <span className="font-mono">central_payment_id</span> against your order, then redirect the customer to{" "}
            <span className="font-mono">payment_url</span>. Calling the endpoint again with the same{" "}
            <span className="font-mono">order_id</span> returns the same payment (no duplicate charge).
          </p>
        </Step>

        <Step n={3} title="Node.js example">
          <Code>{`import crypto from "crypto";

const body = JSON.stringify({
  website_code: process.env.GW_CODE,
  order_id: order.id,
  amount: order.total,
  customer_name: order.name,
  customer_email: order.email,
  customer_phone: order.phone,
  product_name: order.product,
});
const ts = Math.floor(Date.now() / 1000).toString();
const signature = crypto
  .createHmac("sha256", process.env.GW_API_SECRET)
  .update(ts + "." + body)
  .digest("hex");

const res = await fetch("${BASE}/api/payment/forward", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-api-key": process.env.GW_API_KEY,
    "x-timestamp": ts,
    "x-signature": signature,
  },
  body,
});
const data = await res.json();
// redirect the customer:
// res.redirect(data.payment_url)`}</Code>
        </Step>

        <Step n={4} title="PHP example">
          <Code>{`<?php
$body = json_encode([
  "website_code"   => GW_CODE,
  "order_id"       => $order["id"],
  "amount"         => (float) $order["total"],
  "customer_name"  => $order["name"],
  "customer_email" => $order["email"],
  "customer_phone" => $order["phone"],
  "product_name"   => $order["product"],
]);
$ts  = (string) time();
$sig = hash_hmac("sha256", $ts . "." . $body, GW_API_SECRET);

$ch = curl_init("${BASE}/api/payment/forward");
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_POSTFIELDS => $body,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => [
    "content-type: application/json",
    "x-api-key: " . GW_API_KEY,
    "x-timestamp: " . $ts,
    "x-signature: " . $sig,
  ],
]);
$data = json_decode(curl_exec($ch), true);
header("Location: " . $data["payment_url"]);`}</Code>
        </Step>

        <Step n={5} title="Receive the signed webhook (this is the only proof of payment)">
          <p>
            After the gateway receives the EPS notification and re-verifies the payment with EPS, it POSTs to your
            registered webhook URL. The customer coming back in the browser is <b>not</b> proof of payment — only this
            webhook is.
          </p>
          <Code>{`POST <your webhook URL>
X-Event-Id:           <uuid, use it for idempotency>
X-Webhook-Signature:  hex HMAC-SHA256( webhook secret , raw request body )

{
  "event": "payment.success",
  "payment_id": "uuid",
  "central_payment_id": "GP-20260920-A1B2C3D4",
  "order_id": "YOUR-ORDER-123",
  "website_code": "STORE_A",
  "merchant_transaction_id": "GP-20260920-A1B2C3D4",
  "eps_transaction_id": "1234567890",
  "amount": 1500,
  "currency": "BDT",
  "status": "SUCCESS",
  "event_id": "uuid",
  "timestamp": "2026-09-20T08:26:10.309Z"
}`}</Code>
          <p>
            Events: <span className="font-mono">payment.success</span>, <span className="font-mono">payment.failed</span>
            , <span className="font-mono">payment.cancelled</span>. Verify the signature, check you have not already
            processed that <span className="font-mono">event_id</span>, then mark your own order paid and reply with
            HTTP 200. A non-2xx reply is retried up to 5 times (1m, 5m, 15m, 60m).
          </p>
          <Code>{`// Node / Express — raw body is required for the signature
const expected = crypto
  .createHmac("sha256", process.env.GW_WEBHOOK_SECRET)
  .update(rawBody)
  .digest("hex");
if (expected !== req.headers["x-webhook-signature"]) return res.sendStatus(401);

const e = JSON.parse(rawBody);
if (await alreadyHandled(e.event_id)) return res.sendStatus(200);
if (e.event === "payment.success") await markOrderPaid(e.order_id, e.central_payment_id);
res.sendStatus(200);`}</Code>
        </Step>

        <Step n={6} title="Customer return">
          <p>
            After payment the customer is sent back to your registered domain with{" "}
            <span className="font-mono">?payment_status=...&amp;order_id=...</span>. Use it only to show a message —
            update the order status from the webhook.
          </p>
        </Step>

        <Step n={7} title="Errors">
          <Code>{`401  invalid API key / website code, bad or missing signature, stale timestamp
403  website is disabled
409  this order_id already has a completed payment
422  invalid order_id, amount or customer_email
429  rate limit exceeded
503  forwarding or the payment gateway is not configured`}</Code>
          <p>
            Amount is checked exactly against EPS. A mismatch never becomes SUCCESS — it is logged and flagged for
            review in the Forwarded Transactions page.
          </p>
        </Step>
      </div>
    </AdminPanel>
  );
}
