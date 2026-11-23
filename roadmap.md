# Roadmap

- [x] Replace dashboard/analytics markup-based profit with shared per-product costs, include in-house costs, use Bangladesh payment dates, and preserve new order cost snapshots; 43 tests pass and build OK. Database confirms 1568 orders, $3982.59 total revenue and $1.55 paid today.
- [ ] Verify dashboard/analytics profit readback as a signed-in admin — blocked by external unmanaged Supabase without an available session; both pages show login without runtime errors. Historical costs remain explicitly estimated, not asserted as exact.

- [x] Show per-order estimated profit on desktop/mobile Orders and Details; nine calculation tests pass and build OK.
- [ ] Verify profit against real orders through signed-in admin UI — blocked by external unmanaged Supabase without an available admin session; browser reaches the login screen without runtime errors.

- [x] Add admin in-house product draft creation/editing with image, name, description, price and checkout theme; validation and non-admin denial tests pass.
- [ ] Verify signed-in in-house product upload/save/readback — blocked by external unmanaged Supabase without an available admin session.
- [x] Expand in-house product editor with website fields, image upload, category, notes, setup guide, extra details and activation/stock controls on separate pages.
- [x] Support auto-detect, lines, email/password, pipe-separated, CSV, blocks and JSON stock imports with database-enforced duplicate rejection.
- [x] Integrate stock-backed in-house products into the storefront and checkout; verified payments allocate unique stock and complete delivery atomically.
- [x] Test duplicate imports, overlapping delivery calls, payment gating, insufficient stock, retirement and private-data permissions with actual PostgreSQL functions in isolated tests; existing storefront loads 51 visible products.
- [ ] Verify an actual in-house purchase/upload/save/delivery through signed-in admin and customer pages — blocked by external unmanaged Supabase without an available admin session; no real payment performed.

- [x] Add QuickCash image upload in Admin Settings, persist its URL and use it in both checkout themes; public image proxy returns 200 and both checkout images render on mobile.
- [ ] Verify signed-in admin upload/save/readback — blocked by external unmanaged Supabase without an available admin session.

- [x] Replace QuickCash banner in both checkout themes; desktop/mobile screenshots confirm the uploaded image loads from the public asset host, with no mobile overflow.
- [ ] Verify QuickCash banner on the self-hosted live site after redeployment — blocked by the owner updating the live deployment.

- [x] Apply fixed coupon discounts per eligible piece in checkout and server order totals; five numerical tests pass, build OK, actual SAVE-PYLR4T checkout at quantity 10 shows 486.40 BDT discount and 1498 BDT rounded total without submitting payment.

- [x] Fix homepage video and poster delivery on the self-hosted live domain; corrected public host returns video 206 with byte ranges and poster 200; build OK
- [ ] Verify live playback and seeking after the self-hosted deployment is updated — blocked by deployment update and the test browser lacking H.264/AAC playback support

- [x] Compact product details on desktop by placing supporting information below the gallery; verify desktop and mobile layout

- [x] Show ZiniPay webhook URL with copy, secure API-key setup location and initial connection status; check saved payment toggles

- [x] Add ZiniPay checkout, admin saved-state connection check, banner and safe callbacks
- [x] Verify ZiniPay test connection, callback rejection and redirect, invoice/amount/URL validation without real payments
- [ ] Verify ZiniPay admin-save and full live payment/delivery — blocked by live brand key, registered domain and authenticated admin access (external Supabase)

- [x] Per-product order theme (default / step-by-step wizard)
- [x] Coupon system: admin CRUD (percent + fixed), checkout coupon field, server-side discount
- [x] Live preview of each order theme in the admin product editor
- [x] Account sign-up/sign-in, my orders, live support tickets (account holders only)
- [x] Guest ordering stays open + WhatsApp support for guests
- [x] Working cart, order tracking page, admin Support inbox
- [x] Checkout validation + clear error messages (required fields, stock, order failure)
- [x] Cloudflare runtime secret bindings available to Supabase admin and Qorix catalogue
- [x] Storefront shows the real catalogue connection error instead of a false empty state
- [x] Existing owner role verified for baruaujjal43@gmail.com
- [x] Complete responsive audit and fixes across admin, storefront, checkout, and account pages
- [x] Keep live-order statuses distinct: successful green, timeout yellow, failed red

Manual steps for the owner:
- [ ] Test a real payment (Binance Pay / Payokori) end to end with auto-verify
- [ ] Add RESEND_API_KEY so delivery emails actually send
- [ ] Enable "Leaked password protection" in Supabase

- [x] Product stock/quantity must match supplier API exactly (admin + storefront)
- [x] Pending orders expire after 30 minutes -> failed; red mark on order button + support ticket until failed
