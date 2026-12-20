# Aura PayKings checkout

The store and admin panel deploy to `auradisposable.com` from the GitHub `main` branch. The Supabase Edge Function `aura-paykings` processes checkout requests and confirms payment events. The site forwards requests to the function, so the URL shown to PayKings remains `https://auradisposable.com/api/webhooks/paykings`.

## Initial setup

1. Apply the SQL migrations in [supabase/migrations](../supabase/migrations) to Aura's project.
2. Deploy the [Edge Function](../supabase/functions/aura-paykings/index.ts) to the Aura Supabase project. The checked-in function configuration disables the legacy JWT check. The webhook handler verifies the PayKings signature and the checkout handler validates the order against the server-side product catalog and pricing.
3. Set these values in **Supabase → Edge Functions → Secrets**.
   - `PAYKINGS_LIVE_API_KEY` with API permission and `PAYKINGS_LIVE_TOKENIZATION_KEY` with Tokenization permission for Aura's merchant account.
   - `PAYKINGS_WEBHOOK_SIGNING_KEY` from **PayKings → Options → Settings → Webhooks**.
   - `PAYKINGS_LIVE_CHECKOUT` with this project's approved pricing policy as shown below. The basket total is the amount charged. Aura arranges delivery with the customer after checkout.
   - `PAYKINGS_LIVE_ENABLED` set to `0` while verifying the deployment.
4. Publish the site changes through GitHub `main`. Confirm the PayKings `transaction.sale.success` subscription uses the URL above. An unsigned POST should receive `401`.
5. Confirm production credentials and merchant Test Mode. Set `PAYKINGS_LIVE_ENABLED=1` to enable card checkout. Verify a customer-authorized real payment, the successful webhook delivery, and the matching amount and transaction reference in the Aura order panel.

```json
{"shippingCents":0,"taxBasisPoints":0,"taxShipping":false}
```

The function uses the modern server key provided by Supabase in `SUPABASE_SECRET_KEYS`. Keep payment credentials in the Supabase project secrets.

## Updating the existing store and admin

For the catalog and admin update to an already operating store, preserve the current Aura Supabase project, PayKings secrets, webhook subscription and live checkout setting.

1. Record the current order counts, fulfillment statuses and payment references. Check the target schema as well as migration history for changes already applied through the dashboard.
2. Apply only pending migrations. The catalog migration runs once, seeds the existing eight products and retains the legacy manual-order INSERT policy during rollout. Confirm the catalog is available and the existing orders and payment ledger are intact.
3. Update the `aura-paykings` Edge Function while keeping its current secrets and webhook URL. Check checkout configuration and status lookups for existing payment attempts.
4. Publish the compatible storefront and admin. Verify the existing administrator's access, historical orders, unchanged initial catalog pricing and checkout configuration before starting product edits.
5. Verify the next authorized payment and its matching fulfillment record. A real charge requires authorization for the payment.

Keep `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` paired with the Aura project if setting them explicitly. The existing admin account continues to use its Supabase Auth credentials.

For the catalog visibility update, apply `20261220120000_aura_catalog_visibility.sql` once before publishing the new storefront. It permits public reads of active and inactive products and their referenced media. Inactive products have no purchasable variants. Hidden products use the existing archived status and can be restored as drafts. The deployed checkout function already reads active products only, so this migration does not require changing the payment function or its settings.

New catalog images are limited to 4 MB per file in the form, API and storage bucket to fit the [Netlify Functions binary request limit](https://docs.netlify.com/build/functions/configuration/).

Run `node scripts/generate-admin-thumbnails.mjs` after replacing the built-in product images. The generated WebP files serve small admin previews. The storefront and full-size media previews continue to use the original images.

## Order handling

A sale starts an order in the payment ledger. A signed PayKings event for an actual sale creates the fulfillment order. Repeated events confirm the same order. The admin panel shows its order and payment references. Set `PAYKINGS_LIVE_ENABLED=0` to pause new payments while allowing status checks and webhook confirmation for existing orders.

Checkout collects street, city, state, and ZIP for delivery. Customers can use that address for billing or enter a separate billing address. Aura stores the delivery address and the admin uses the customer's contact details to arrange delivery.

On loopback, `npm run dev` uses the local PayKings test settings and SQLite test ledger when configured. `npm run dev:admin` launches a separate SQLite preview with demo orders and manual checkout.
