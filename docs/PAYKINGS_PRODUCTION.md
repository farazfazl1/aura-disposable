# Aura PayKings checkout

The store and admin panel deploy to `auradisposable.com` from the GitHub `main` branch. The Supabase Edge Function `aura-paykings` processes checkout requests and confirms payment events. The site forwards requests to the function, so the URL shown to PayKings remains `https://auradisposable.com/api/webhooks/paykings`.

## Deployment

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

## Order handling

A sale starts an order in the payment ledger. A signed PayKings event for an actual sale creates the fulfillment order. Repeated events confirm the same order. The admin panel shows its order and payment references. Set `PAYKINGS_LIVE_ENABLED=0` to pause new payments while allowing status checks and webhook confirmation for existing orders.

Checkout collects street, city, state, and ZIP for delivery. Customers can use that address for billing or enter a separate billing address. Aura stores the delivery address and the admin uses the customer's contact details to arrange delivery.

The loopback development checkout uses the existing local PayKings test settings and SQLite test ledger.
