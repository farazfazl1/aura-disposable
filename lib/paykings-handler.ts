import { z } from "zod"
import { checkoutAddressSchema, zipCodeSchema } from "@/lib/checkout-address"
import { createPayKingsOrderId, submitPayKingsPayment } from "@/lib/paykings"
import { calculateCheckoutTotal, noCheckoutCharges, type PayKingsCheckout, type PayKingsOrder, type PayKingsResult } from "@/lib/paykings-checkout"
import { checkoutItemsSchema, orderCustomerSchema, orderSnapshot, quoteOrder } from "@/lib/order-quote"
import type { StoreProduct } from "@/lib/storeCatalog"
import type { StoreSettings } from "@/lib/store-settings"

export type PayKingsReservation = {
  order_id: string
  attempt_id: string
  fingerprint: string
  amount_cents: number
  order_details: object
}

export type PayKingsOrders = {
  find(attemptId: string): Promise<PayKingsOrder | null>
  reserve(order: PayKingsReservation): Promise<PayKingsOrder | null>
  record(order: PayKingsOrder, result: Awaited<ReturnType<typeof submitPayKingsPayment>>): Promise<PayKingsOrder>
}

const attemptIdSchema = z.string().uuid()
const checkoutSchema = orderCustomerSchema.extend({
  attemptId: attemptIdSchema,
  paymentToken: z.string().trim().min(1).max(256),
  expectedAmountCents: z.number().int().positive().optional(),
  billingZip: zipCodeSchema.optional(),
  billingAddress: checkoutAddressSchema.optional(),
  items: checkoutItemsSchema,
})

export function payKingsOrderResponse(order: PayKingsOrder) {
  const result: PayKingsResult = {
    orderId: order.order_id,
    amountCents: order.amount_cents,
    status: order.status,
  }
  return Response.json(result, {
    status: order.status === "processing" || order.status === "unknown" ? 202 : 200,
    headers: { "Cache-Control": "no-store" },
  })
}

export async function readPayKingsCheckout(
  request: Request,
  checkout: PayKingsCheckout,
  findOrder?: PayKingsOrders["find"],
) {
  const attemptId = new URL(request.url).searchParams.get("attemptId")
  if (attemptId === null) return Response.json(checkout, { headers: { "Cache-Control": "no-store" } })
  const attempt = attemptIdSchema.safeParse(attemptId)
  if (!attempt.success) {
    return Response.json({ error: "Order reference is missing." }, { status: 400 })
  }

  try {
    const order = await findOrder?.(attempt.data)
    if (order) return payKingsOrderResponse(order)
    return Response.json({ error: "Order was not found." }, { status: 404 })
  } catch {
    return Response.json({ error: "Order status is temporarily unavailable." }, { status: 503 })
  }
}

export async function startPayKingsCheckout(
  request: Request,
  { checkout, apiKey, origin, orders, readProducts, readSettings }: {
    checkout: PayKingsCheckout
    apiKey?: string
    origin: string
    orders?: PayKingsOrders
    readProducts: () => Promise<StoreProduct[]>
    readSettings: () => Promise<StoreSettings>
  },
) {
  if (request.headers.get("origin") !== origin) {
    return Response.json({ error: "Checkout must start from the Aura store." }, { status: 403 })
  }

  const rawBody = await request.text()
  if (rawBody.length > 64_000) {
    return Response.json({ error: "The order is too large." }, { status: 413 })
  }
  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return Response.json({ error: "The order could not be read." }, { status: 400 })
  }
  const parsed = checkoutSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: "Check the delivery details and basket, then try again." }, { status: 400 })
  }

  const { attemptId, paymentToken, expectedAmountCents, billingZip, billingAddress, items, ...customer } = parsed.data
  if (!orders) return Response.json({ error: "Online payment is currently unavailable." }, { status: 503 })

  // An attempt ID identifies the first reserved order, including orders created
  // before catalog or snapshot changes. Check it before quoting a new order.
  try {
    const existing = await orders.find(attemptId)
    if (existing) return payKingsOrderResponse(existing)
  } catch {
    return Response.json({ error: "Order status is temporarily unavailable." }, { status: 503 })
  }

  if ((checkout.mode !== "live" && checkout.mode !== "test") || !apiKey) {
    return Response.json({ error: "Online payment is currently unavailable." }, { status: 503 })
  }
  const mode = checkout.mode
  const deliveryAddress = typeof customer.address === "string" ? undefined : customer.address
  const cardAddress = billingAddress ?? deliveryAddress
  let catalog: StoreProduct[]
  let settings: StoreSettings
  try { [catalog, settings] = await Promise.all([readProducts(), readSettings()]) } catch {
    return Response.json({ error: "The catalog or checkout settings are temporarily unavailable." }, { status: 503 })
  }
  const quote = quoteOrder(catalog, items, settings)
  if ("error" in quote) return Response.json({ error: quote.error }, { status: 400 })
  const totals = calculateCheckoutTotal(quote.pricing.totalCents, quote.paymentTest ? noCheckoutCharges : checkout.charges)
  // The existing payment ledger stores amount_cents as a PostgreSQL integer.
  if (totals.totalCents > 2_147_483_647) {
    return Response.json({ error: "The order amount is too large. Reduce the quantity and try again." }, { status: 400 })
  }
  if ((mode === "live" || expectedAmountCents !== undefined) && totals.totalCents !== expectedAmountCents) {
    return Response.json({ error: "The order total changed. Review your basket and confirm the new amount." }, { status: 400 })
  }
  if (checkout.billingZipRequired && !cardAddress && !billingZip) {
    return Response.json({ error: "Enter the ZIP code for the card billing address." }, { status: 400 })
  }

  const orderDetails = orderSnapshot(customer, quote, totals)
  const fingerprintPayload = JSON.stringify(billingAddress ? { ...orderDetails, billingAddress } : orderDetails)
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fingerprintPayload))
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  const orderId = createPayKingsOrderId()
  return chargePayKingsOrder(orders, {
    order_id: orderId,
    attempt_id: attemptId,
    fingerprint,
    amount_cents: totals.totalCents,
    order_details: orderDetails,
  }, { apiKey, totals, paymentToken, mode, billingZip, billingAddress: cardAddress, deliveryAddress })
}

export async function chargePayKingsOrder(
  orders: PayKingsOrders,
  order: PayKingsReservation,
  paymentInput: Omit<Parameters<typeof submitPayKingsPayment>[0], "orderId">,
) {
  try {
    const reserved = await orders.reserve(order)
    if (!reserved) {
      const existing = await orders.find(order.attempt_id)
      if (existing) return payKingsOrderResponse(existing)
      return Response.json({ error: "Checkout could not confirm the order. Check its status before trying again." }, { status: 503 })
    }

    const payment = await submitPayKingsPayment({ ...paymentInput, orderId: order.order_id })
    return payKingsOrderResponse(await orders.record(reserved, payment))
  } catch {
    console.error("PayKings checkout could not update the order", { orderId: order.order_id, mode: paymentInput.mode })
    return Response.json({ error: "Checkout could not confirm the order. Check its status before trying again." }, { status: 503 })
  }
}
