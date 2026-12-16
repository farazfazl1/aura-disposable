import { z } from "zod"
import type { CheckoutAddress } from "@/lib/checkout-address"
import { noCheckoutCharges, type PayKingsCheckout } from "@/lib/paykings-checkout"

export const payKingsOrderId = /^AURA-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
export const payKingsTransactionId = /^[1-9]\d{0,24}$/
const liveHost = "auradisposable.com"
const loopbackHost = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i
const endpoint = "https://paykings.transactiongateway.com/api/transact.php"
const unknown = { status: "unknown", transactionId: null, responseCode: null } as const

const checkoutRules = z.object({
  shippingCents: z.number().int().min(0).max(100_000),
  taxBasisPoints: z.number().int().min(0).max(10_000),
  taxShipping: z.boolean(),
  billingZipRequired: z.boolean().default(false),
}).strict()

export function isPayKingsLiveHost(host: string | null) {
  return process.env.NODE_ENV === "production" && host?.toLowerCase() === liveHost
}

export function isPayKingsTestHost(host: string | null) {
  return process.env.NODE_ENV === "development" && loopbackHost.test(host ?? "")
}

export function getPayKingsLiveDbConfig() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && secret ? { url, secret } : null
}

export function getPayKingsCheckout(host: string | null): PayKingsCheckout {
  if (isPayKingsTestHost(host)) {
    const tokenizationKey = process.env.NEXT_PUBLIC_PAYKINGS_TEST_TOKENIZATION_KEY
    if (process.env.PAYKINGS_TEST_API_KEY && tokenizationKey) {
      return { mode: "test", tokenizationKey, charges: noCheckoutCharges, billingZipRequired: false }
    }
  }

  if (!isPayKingsLiveHost(host) || process.env.PAYKINGS_LIVE_ENABLED !== "1") {
    return { mode: "manual" }
  }

  const tokenizationKey = process.env.PAYKINGS_LIVE_TOKENIZATION_KEY
  if (!process.env.PAYKINGS_LIVE_API_KEY || !tokenizationKey ||
      !process.env.PAYKINGS_WEBHOOK_SIGNING_KEY || !getPayKingsLiveDbConfig()) {
    return { mode: "unavailable" }
  }

  try {
    const rules = checkoutRules.safeParse(JSON.parse(process.env.PAYKINGS_LIVE_CHECKOUT ?? "null"))
    if (!rules.success) return { mode: "unavailable" }
    const { billingZipRequired, ...charges } = rules.data
    return { mode: "live", tokenizationKey, charges, billingZipRequired }
  } catch {
    return { mode: "unavailable" }
  }
}

export async function submitPayKingsPayment({
  apiKey,
  orderId,
  totals,
  paymentToken,
  mode,
  billingZip,
  billingAddress,
  deliveryAddress,
}: {
  apiKey: string
  orderId: string
  totals: { totalCents: number; taxCents: number; shippingCents: number }
  paymentToken: string
  mode: "test" | "live"
  billingZip?: string
  billingAddress?: CheckoutAddress
  deliveryAddress?: CheckoutAddress
}) {
  const body = new URLSearchParams({
    security_key: apiKey,
    type: "sale",
    orderid: orderId,
    amount: (totals.totalCents / 100).toFixed(2),
    currency: "USD",
    payment_token: paymentToken,
    customer_receipt: "false",
  })
  if (mode === "test") body.set("test_mode", "enabled")
  if (billingAddress) {
    body.set("address1", billingAddress.street)
    body.set("city", billingAddress.city)
    body.set("state", billingAddress.state)
    body.set("zip", billingAddress.zipCode)
    body.set("country", "US")
  } else if (billingZip) {
    body.set("zip", billingZip)
  }
  if (deliveryAddress) {
    body.set("shipping_address1", deliveryAddress.street)
    body.set("shipping_city", deliveryAddress.city)
    body.set("shipping_state", deliveryAddress.state)
    body.set("shipping_zip", deliveryAddress.zipCode)
    body.set("shipping_country", "US")
  }
  if (totals.taxCents) body.set("tax", (totals.taxCents / 100).toFixed(2))
  if (totals.shippingCents) body.set("shipping", (totals.shippingCents / 100).toFixed(2))

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      body,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(18_000),
    })
    if (!response.ok) return unknown

    const fields = new URLSearchParams(await response.text())
    const result = fields.get("response")
    const reference = fields.get("orderid")
    const code = fields.get("response_code")
    const id = fields.get("transactionid")
    const responseCode = code && /^\d{3}$/.test(code) ? code : null
    const transactionId = id && payKingsTransactionId.test(id) ? id : null

    if (reference && reference !== orderId) return unknown
    if (result === "1" && responseCode === "100" && transactionId && reference === orderId) {
      return { status: "approved", transactionId, responseCode } as const
    }
    if (result === "2" && responseCode?.startsWith("2")) {
      return { status: "declined", transactionId, responseCode } as const
    }
    if (result === "3" && responseCode && /^[34]/.test(responseCode)) {
      const needsConfirmation = ["420", "421", "430"].includes(responseCode)
      return { status: needsConfirmation ? "unknown" : "failed", transactionId, responseCode } as const
    }
    return unknown
  } catch {
    return unknown
  }
}
