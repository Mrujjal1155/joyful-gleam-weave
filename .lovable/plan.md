# Full responsive experience plan

## Goal
Make the complete storefront, checkout, account area, and admin panel feel natural on mobile, tablet, laptop, and wide desktop without changing existing data or business logic.

## What will change

### 1. Shared page shells
- Stabilize the admin, storefront, and account headers with responsive grid/flex rules so titles, logos, actions, and menus never collide.
- Keep desktop sidebars fixed and useful, while mobile uses accessible slide-out navigation with comfortable touch targets.
- Respect mobile safe areas for the bottom navigation, floating support button, dialogs, and page bottoms.
- Apply consistent page widths and responsive gutters from small phones through wide screens.

### 2. Admin pages
- Convert dense admin tables into mobile-friendly record cards where necessary; retain full sortable/scannable tables on tablet/desktop.
- Make search, filters, date controls, status actions, and page-level buttons wrap or stack cleanly.
- Make product/order editors, confirmation dialogs, settings forms, analytics, support, currency, coupons, and forwarding pages fit short and narrow screens with internal scrolling where needed.
- Preserve every current admin action and all real data.

### 3. Customer pages
- Audit and correct the home page, category/product grids, product details, cart, checkout themes, order confirmation, tracking, authentication, account, support, popup, maintenance screen, and footer.
- Ensure product actions remain visible, checkout/payment choices stay readable, long IDs/emails/credentials wrap safely, and videos/images scale without overflow.
- Keep the fixed mobile navigation from covering content and remove unintended horizontal or blank scrolling.

### 4. Interaction polish
- Use at least 44px touch targets for important mobile actions.
- Add safe truncation or wrapping for long content while keeping full values available where needed.
- Keep motion subtle and disable nonessential motion for users requesting reduced motion.
- Preserve the existing visual design, colors, payment behavior, order logic, EPS forwarding, and integrations.

## Verification
- Check representative public and admin pages at phone, tablet, laptop, and wide desktop widths.
- Test menus, dialogs, forms, tables/cards, cart, checkout, tracking, and fixed navigation for clipping and overlap.
- Confirm there is no unintended horizontal overflow and that the project finishes with a clean build.
