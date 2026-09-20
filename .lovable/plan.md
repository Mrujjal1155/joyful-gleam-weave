# Cloudflare login and product loading fix

## Goal
Restore admin access for the existing owner account and make the storefront show Qorix products instead of a blank catalogue.

## Changes
- Check the deployed health endpoint and live product request to identify which runtime value or upstream response is failing.
- Verify the existing owner’s `user_roles` row and its read access; repair only the missing role/access path if needed.
- Preserve the current Supabase project and all existing data.
- Make catalogue failures visible and actionable instead of silently rendering “0 products”.
- Add a Cloudflare-compatible server-side fallback for the Qorix key only if the configured secret binding uses an existing alternate name.
- Validate the live storefront and admin gate after the next deployment.

## Technical details
- Keep authentication, products, payments, EPS, orders, and database structure unchanged except for the minimum role/policy correction proven necessary.
- Never expose secret values; diagnostics report only configuration presence and safe provider error text.
- No redesign or unrelated changes.
