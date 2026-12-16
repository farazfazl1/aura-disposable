# PayKings production checkout

The Aura production host is `auradisposable.com`. Netlify deploys the site from `main`.

1. Apply [the checkout migration](../supabase/migrations/20261213121500_paykings_checkout.sql) to the Supabase project that contains Aura's `purchase_requests` table.
2. Set the following variables for the Production context in **Netlify → Project configuration → Environment variables**. They are read by Netlify Functions.
   - `SUPABASE_URL` (or the existing `NEXT_PUBLIC_SUPABASE_URL`) and `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) for that Supabase project.
   - `PAYKINGS_LIVE_API_KEY` with API permission and `PAYKINGS_LIVE_TOKENIZATION_KEY` with Tokenization permission for Aura's merchant account.
   - `PAYKINGS_WEBHOOK_SIGNING_KEY` from **PayKings → Options → Settings → Webhooks**.
   - `PAYKINGS_LIVE_CHECKOUT` as JSON with the approved `shippingCents`, `taxBasisPoints` and `taxShipping` values. Include `billingZipRequired: true` if PayKings requires the card billing ZIP. Use a single tax rate only if it applies across the supported delivery area.
3. Configure the merchant's `transaction.sale.success` event at `https://auradisposable.com/api/webhooks/paykings`. Keep the API key, signing key and Supabase secret in server-side secret settings.
4. Confirm the account can run USD card sales via Collect.js and the Payment API, and confirm the gateway's Test Mode has been turned off. Set `PAYKINGS_LIVE_ENABLED=1` for Production and redeploy. Verify an authorized payment in PayKings and check the same reference and amount in the Aura order panel.

The payment response reserves the order and starts confirmation. A signed PayKings event for an actual sale creates the fulfillment order. The dashboard shows its PayKings order and transaction references. Removing the live enable flag pauses new card payments while leaving status checks and confirmations available.

Checkout collects street, city, state, and ZIP for delivery. Customers can use that address for card billing or enter a separate billing address. PayKings receives the billing and shipping fields, and Aura stores the delivery address on the order.

The loopback development checkout still uses the local PayKings test settings and the SQLite test ledger.

To stage the production connection locally, place the five connection variables in `.env.production.local` with `PAYKINGS_LIVE_ENABLED=0`. Use the Netlify steps above to save the production values and activate checkout once the delivery and tax rules are confirmed.
