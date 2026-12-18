import { z } from "zod"
import { auraOrigin } from "@/lib/aura-project"
import { checkoutAddressSchema, formatCheckoutAddress } from "@/lib/checkout-address"
import { createPayKingsOrderId } from "@/lib/paykings"
import { calculateCheckoutTotal, noCheckoutCharges, payKingsTestProduct, type PayKingsCheckout } from "@/lib/paykings-checkout"
import { chargePayKingsOrder, payKingsOrderResponse, type PayKingsOrders } from "@/lib/paykings-handler"

const linkSchema = z.object({
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  attemptId: z.string().uuid(),
  expiresAt: z.string().datetime(),
})

const paymentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  billingAddress: checkoutAddressSchema,
  paymentToken: z.string().trim().min(1).max(256),
  expectedAmountCents: z.literal(payKingsTestProduct.amountCents),
}).strict()

async function authorizeTestLink(request: Request, settings: string | undefined) {
  const token = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
  if (!token || !settings) return null
  try {
    const link = linkSchema.safeParse(JSON.parse(settings))
    if (!link.success || Date.parse(link.data.expiresAt) <= Date.now()) return null
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))
    const digest = Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("")
    return digest === link.data.digest ? link.data : null
  } catch {
    return null
  }
}

export async function handlePayKingsPaymentTest(request: Request, options: {
  settings?: string
  checkout: PayKingsCheckout
  apiKey?: string
  orders?: PayKingsOrders
}) {
  const link = await authorizeTestLink(request, options.settings)
  if (!link) return Response.json({ error: "This payment link is invalid or has expired." }, { status: 404 })
  if (request.method !== "GET" && request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "GET, POST" } })
  }
  if (request.method === "POST" && request.headers.get("origin") !== auraOrigin) {
    return Response.json({ error: "Open the payment link on the Aura website." }, { status: 403 })
  }

  const { checkout, apiKey, orders } = options
  if (orders) {
    const existing = await orders.find(link.attemptId)
    if (existing) return payKingsOrderResponse(existing)
  }
  if (checkout.mode !== "live" || !apiKey || !orders) {
    return Response.json({ error: "Card payment is temporarily unavailable." }, { status: 503 })
  }
  if (request.method === "GET") {
    return Response.json({
      status: "ready",
      amountCents: payKingsTestProduct.amountCents,
      tokenizationKey: checkout.tokenizationKey,
    })
  }

  const rawBody = await request.text()
  if (rawBody.length > 8_000) return Response.json({ error: "The request is too large." }, { status: 413 })
  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return Response.json({ error: "The request could not be read." }, { status: 400 })
  }
  const parsed = paymentSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: "Check the billing details and the amount." }, { status: 400 })
  }

  const { name, email, billingAddress, paymentToken } = parsed.data
  const { name: productName, amountCents } = payKingsTestProduct
  const totals = calculateCheckoutTotal(amountCents, noCheckoutCharges)
  return chargePayKingsOrder(orders, {
    order_id: createPayKingsOrderId(),
    attempt_id: link.attemptId,
    fingerprint: link.digest,
    amount_cents: totals.totalCents,
    order_details: {
      customer: {
        name,
        email,
        phone: "",
        address: formatCheckoutAddress(billingAddress),
        deliveryArea: "Payment verification",
      },
      quantity: 1,
      totals,
      productName,
      deliveryNote: JSON.stringify({
        kind: "basket_order",
        paymentTest: true,
        subtotal: amountCents / 100,
        items: [{ name: productName, format: "Card payment", quantity: 1, lineTotal: amountCents / 100 }],
      }),
    },
  }, { apiKey, totals, paymentToken, mode: "live", billingAddress })
}
