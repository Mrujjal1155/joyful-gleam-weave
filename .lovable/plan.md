# QORIX Storefront + Payment System Copy Plan

## Goal
Copy the public storefront design from `Mrujjal1155/qorix-final` and add its payment system, but keep products coming from the existing QORIX reseller API. Customer pays first, then the site fulfills via the QORIX API.

## Scope (user confirmed)
- Copy only the public storefront: Home, Store, Product, Checkout, Order Confirmation.
- Payment methods: Binance Pay, USDT BEP-20, USDT TRC-20, Paykori (bKash/Nagad/Rocket).
- Order flow: customer pays → payment auto-verified → site places QORIX API order → delivered content shown to customer.
- Exclude: admin, reseller portal, account, Telegram bot, supplier sync, email.

## Technical approach

### 1. Design system
- Replace `src/styles.css` with the QORIX repo's full theme (light/dark, oklch tokens, animations, glass-panel, card-glow).
- Copy shared components:
  - `StoreShell` (header, footer, nav, mobile menu, currency/theme)
  - `ProductCard`, `CategoryIcon`, `BrandLogo`, `HeroAnimation`, `FeatureButtons`
  - `CountryFlag`, `LanguageSwitcher`, `ThemeToggle`
- Copy helpers: `prefs.tsx`, `site-content.ts`, `site-url.ts`, `use-site-content.ts`.
- Keep shadcn/ui components already present.

### 2. Pages
- `src/routes/index.tsx` → QORIX landing (hero, categories, featured products) using QORIX API data.
- `src/routes/store.index.tsx` → All products grid with search + category pills.
- `src/routes/store.$id.tsx` → Product detail page with quantity, price, stock, Buy Now.
- `src/routes/checkout.tsx` → Multi-step checkout (details → pay → confirm) with payment method selection.
- `src/routes/order.confirmation.tsx` → Order summary + status.

### 3. Data layer
- Extend `src/lib/qorix.functions.ts`:
  - `listStorefront` returns categories + products (margin applied) + hero items.
  - `getStoreProduct` returns one product with stock.
- Create `src/lib/store.functions.ts` for storefront-only server logic (payment info, order creation, tracking).
- Create `src/lib/payments/verify.server.ts`:
  - Binance Pay / USDT auto-verify using Binance SAPI.
  - Paykori verify via `payment/verify` endpoint.
  - Fallback to pending if keys are missing.

### 4. Database (Supabase)
New `orders` table:
```
id, order_no, product_id, product_name, quantity, unit_price, total, status,
customer_name, customer_email, payment_method, txid, qorix_order_id,
delivered_content, created_at, updated_at
```
Migration will include GRANTs for authenticated/service_role and RLS policies.

### 5. Order flow
1. Customer picks product → Checkout.
2. Enters name/email, chooses payment method.
3. For crypto: shows exact amount + address/Pay ID.
4. For Paykori: redirects to hosted checkout.
5. Customer submits TXID or returns from Paykori.
6. Server verifies payment:
   - Crypto: Binance API or blockchain explorer.
   - Paykori: gateway verify call.
7. On success: call QORIX `/orders` API, store delivered items, mark `completed`.
8. On failure/pending: store order as `pending`, show tracking.

### 6. Secrets required
- `QORIX_KEY` (already saved)
- `BINANCE_API_KEY` + `BINANCE_API_SECRET` (for Binance Pay / USDT deposit auto-verify)
- `PAYKORI_API_KEY` (for Paykori hosted checkout + verify)
- Optional: `BSCSCAN_API_KEY`, `TRONGRID_API_KEY` (fallback on-chain verification)
- Payment addresses stored in DB/env: `USDT_BEP20_ADDRESS`, `USDT_TRC20_ADDRESS`, `BINANCE_PAY_ID`

### 7. Verification strategy
- Binance SAPI is the primary auto-verify path because the repo already has working code.
- If Binance keys are missing, the checkout falls back to "pending" and asks the admin to verify manually.
- Paykori verification always goes through Paykori's server-to-server API.

### 8. Out of scope
- Admin panel, reseller portal, account pages, Telegram bot, email receipts, supplier sync, multi-language content management.

## Risks
- Auto-verification depends on third-party API keys and can fail silently; fallback to pending keeps orders safe.
- The QORIX repo uses its own product/category tables; we map the same UI to the QORIX API response shape.
- Copying the full design system is a large file change; build errors will be fixed as they appear.

## Success criteria
- Home, Store, Product, Checkout, Confirmation pages look like the GitHub repo.
- Products and prices come from QORIX API with 50% margin.
- Customer can place an order, pay via chosen method, and see confirmation.
- Verified orders trigger QORIX API fulfillment and show delivered codes/accounts.
