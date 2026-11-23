<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Administrative roles are provisioned out-of-band; the public app never offers a first-user admin claim because that enables privilege takeover.
- Admin 2FA is enrolled voluntarily from Admin Settings; only accounts with an already verified factor are challenged during sign-in.
- New metered AI translations require a verified signed-in user; anonymous visitors may only read cached translations to prevent cost abuse.
- The browser Supabase client always reads the active VITE_SUPABASE_* environment binding; never hardcode a project URL or key, because reconnecting projects would send login requests to the wrong backend.
- ZiniPay API keys are saved write-only by admins into the service-role-only payment_credentials table (never bot_settings, never returned to the browser beyond a masked hint), with the ZINIPAY_API_KEY runtime secret as fallback, so self-hosted deployments can be configured from the admin panel without exposing the key.
- ZiniPay settlement requires the stored invoice ID and original BDT amount, then provider verification and atomic payment/fulfilment locks, to prevent cross-order payment reuse and exchange-rate drift.
- ZiniPay documentation demo keys may test connectivity but never enable customer checkout or fulfil real orders, because simulated payments are not real funds.
- Product details use independent desktop columns, with supporting information below the gallery and after purchase controls on mobile, to avoid empty gallery-column space.
- Store the checkout WhatsApp number in `orders.customer_phone`, never only in `notes` — gateway errors and settlement overwrite notes.
- Checkout renders a neutral skeleton until a fresh product read decides the order theme, then locks it — cached products can carry a stale theme and flash the wrong template.
- Payment settlement and supplier delivery are wrapped in keepAlive() (ctx.waitUntil via AsyncLocalStorage set in src/server.ts), because Cloudflare cancels in-flight work when the caller disconnects and leaves orders stuck at "paid".
- The homepage explainer resolves both CDN video and poster pointers against the public Lovable asset host, not the self-hosted custom domain which lacks the asset gateway; preserve native controls, no autoplay, and no preloading.
- Coupon preview and order creation use the shared pure coupon-discount calculator, passing the validated line quantity, so displayed and charged totals follow identical rounding rules.
- The homepage order walkthrough is a client-only illustrative state machine beside the live feed, reusing public catalogue and enabled gateway reads without invoking real payment or order mutations.
- Storefront and checkout resolve custom pricing through the shared pure pricing helper; persist automatic replacements with a conditional old-price match to keep subsequent reads consistent and avoid duplicate notices.
- QuickCash keys (public key, API secret, optional webhook secret) live in the service-role-only payment_credentials table, and settlement re-checks the stored invoice and BDT amount with QuickCash payment-status, because webhooks and return visits are only hints.
- Both checkout themes prefer the admin-uploaded QuickCash image setting served through the same-origin private-storage asset proxy; only the bundled fallback resolves against the public Lovable asset host because self-hosted domains lack the Lovable asset gateway.
- In-house metadata uses a public-safe column projection and existing image uploader; active stock-backed products join the shared catalogue with an `inhouse:` ID, while costs and account contents stay server-only.
- In-house imports normalize stock identities across supported formats and enforce a global fingerprint uniqueness constraint, including sold/retired history; delivery locks the stored paid order and product in one PostgreSQL transaction so callbacks cannot allocate twice or partially deliver.
- All admin accounting shares saved order unit cost × quantity subtracted from stored discounted total for paid/completed orders; only legacy rows fall back to explicitly estimated current supplier/in-house costs, unknown costs invalidate totals, and daily income uses paid_at in Bangladesh time. New orders snapshot raw supplier costs or trigger-captured private in-house costs so later catalogue edits cannot rewrite history.
