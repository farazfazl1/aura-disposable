import { createHash, randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { checkoutAddressSchema, deliveryAddressSchema, formatCheckoutAddress, zipCodeSchema } from "@/lib/checkout-address"
import { getPayKingsCheckout, isPayKingsLiveHost, isPayKingsTestHost, submitPayKingsPayment } from "@/lib/paykings"
import { calculateCheckoutTotal, type PayKingsOrder, type PayKingsResult } from "@/lib/paykings-checkout"
import { findPayKingsLiveOrder, reservePayKingsLiveOrder, storePayKingsLiveResponse } from "@/lib/paykings-live"
import { openPayKingsTestOrders } from "@/lib/paykings-test"
import { calculateOrderPricing, MAX_ORDER_QUANTITY, MINIMUM_ORDER_TOTAL, PERMANENT_DISCOUNT_PERCENT } from "@/lib/pricing"
import { isStoreFormatAvailable, STORE_PRODUCTS } from "@/lib/storeCatalog"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const phone = /^\+?1?\s?\(?[2-9]\d{2}\)?[\s.\-]?\d{3}[\s.\-]?\d{4}$/
const attemptIdSchema = z.string().uuid()
const checkoutSchema = z.object({
  attemptId: attemptIdSchema,
  paymentToken: z.string().trim().min(1).max(256),
  expectedAmountCents: z.number().int().positive().optional(),
  billingZip: zipCodeSchema.optional(),
  billingAddress: checkoutAddressSchema.optional(),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().regex(phone).max(35),
  address: z.union([deliveryAddressSchema, z.string().trim().min(1).max(300)]),
  deliveryArea: z.literal("orange-county"),
  items: z.array(z.object({
    slug: z.string().trim().toLowerCase().min(1).max(80),
    format: z.string().trim().toLowerCase().min(1).max(12),
    color: z.string().trim().min(1).max(60).optional(),
    quantity: z.number().int().min(1).max(MAX_ORDER_QUANTITY),
  })).min(1).max(MAX_ORDER_QUANTITY),
})

function orderResponse(order: PayKingsOrder) {
  const result: PayKingsResult = {
    orderId: order.order_id,
    amountCents: order.amount_cents,
    status: order.status,
  }
  return NextResponse.json(result, {
    status: order.status === "processing" || order.status === "unknown" ? 202 : 200,
    headers: { "Cache-Control": "no-store" },
  })
}

export async function GET(request: NextRequest) {
  const host = request.headers.get("host")
  const mode = getPayKingsCheckout(host)
  const attemptId = request.nextUrl.searchParams.get("attemptId")
  if (attemptId === null) return NextResponse.json(mode, { headers: { "Cache-Control": "no-store" } })
  const attempt = attemptIdSchema.safeParse(attemptId)
  if (!attempt.success) {
    return NextResponse.json({ error: "Order reference is missing." }, { status: 400 })
  }

  try {
    // Let buyers check existing payments even after new online payments have been paused.
    if (isPayKingsLiveHost(host)) {
      const order = await findPayKingsLiveOrder(attempt.data)
      if (order) return orderResponse(order)
    } else if (isPayKingsTestHost(host) && mode.mode === "test") {
      const database = await openPayKingsTestOrders()
      try {
        const order = database.prepare("SELECT * FROM orders WHERE attempt_id = ?").get(attempt.data) as PayKingsOrder | undefined
        if (order) return orderResponse(order)
      } finally {
        database.close()
      }
    }
    return NextResponse.json({ error: "Order was not found." }, { status: 404 })
  } catch {
    return NextResponse.json({ error: "Order status is temporarily unavailable." }, { status: 503 })
  }
}

export async function POST(request: NextRequest) {
  const host = request.headers.get("host")
  const checkout = getPayKingsCheckout(host)
  if (checkout.mode !== "live" && checkout.mode !== "test") {
    return NextResponse.json({ error: "Online payment is currently unavailable." }, { status: 503 })
  }
  const mode = checkout.mode
  const apiKey = mode === "live" ? process.env.PAYKINGS_LIVE_API_KEY : process.env.PAYKINGS_TEST_API_KEY
  if (!apiKey) return NextResponse.json({ error: "Online payment is currently unavailable." }, { status: 503 })

  const origin = mode === "live" ? "https://auradisposable.com" : `${request.nextUrl.protocol}//${host}`
  if (request.headers.get("origin") !== origin) {
    return NextResponse.json({ error: "Checkout must start from the Aura store." }, { status: 403 })
  }

  const rawBody = await request.text()
  if (rawBody.length > 64_000) {
    return NextResponse.json({ error: "The order is too large." }, { status: 413 })
  }
  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: "The order could not be read." }, { status: 400 })
  }
  const parsed = checkoutSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the delivery details and basket, then try again." }, { status: 400 })
  }

  const { attemptId, paymentToken, expectedAmountCents, billingZip, billingAddress, items, ...customer } = parsed.data
  const deliveryAddress = typeof customer.address === "string" ? undefined : customer.address
  const cardAddress = billingAddress ?? deliveryAddress
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0)
  if (quantity > MAX_ORDER_QUANTITY) {
    return NextResponse.json({ error: `An order can contain up to ${MAX_ORDER_QUANTITY} items.` }, { status: 400 })
  }

  const pricing = calculateOrderPricing(quantity)
  if (pricing.total < MINIMUM_ORDER_TOTAL) {
    return NextResponse.json({ error: `The minimum order is $${MINIMUM_ORDER_TOTAL} after discounts.` }, { status: 400 })
  }
  const totals = calculateCheckoutTotal(Math.round(pricing.total * 100), checkout.charges)
  if (mode === "live" && totals.totalCents !== expectedAmountCents) {
    return NextResponse.json({ error: "The order total changed. Reopen checkout to review the amount." }, { status: 400 })
  }
  if (checkout.billingZipRequired && !cardAddress && !billingZip) {
    return NextResponse.json({ error: "Enter the ZIP code for the card billing address." }, { status: 400 })
  }

  const lines = items.map((item) => {
    const product = STORE_PRODUCTS.find((entry) => entry.slug === item.slug)
    if (!product || !isStoreFormatAvailable(item.slug, item.format)) return null

    const colors = product.colors ?? []
    const color = colors.find((option) => option.name.toLowerCase() === item.color?.toLowerCase())
    if (item.color && !color) return null

    return {
      ...item,
      name: product.name,
      color: color?.name ?? colors[0]?.name,
      unitPrice: pricing.unitPrice,
    }
  })
  const validLines = lines.filter((line) => line !== null)
  if (validLines.length !== lines.length) {
    return NextResponse.json({ error: "One of the selected products or variants is unavailable." }, { status: 400 })
  }

  const order = {
    customer: typeof customer.address === "string"
      ? customer
      : { ...customer, address: formatCheckoutAddress(customer.address) },
    items: validLines,
    pricing,
    currency: "USD",
  }
  const orderDetails = mode === "test" ? { ...order, deliveryAddress } : {
    ...order,
    quantity,
    totals,
    productName: validLines.map((line) => `${line.quantity}× ${line.name} ${line.format}${line.color ? ` ${line.color}` : ""}`).join(", "),
    deliveryNote: JSON.stringify({
      kind: "basket_order",
      volumeSubtotal: pricing.volumeSubtotal,
      permanentDiscount: pricing.permanentDiscount,
      discountPercent: PERMANENT_DISCOUNT_PERCENT,
      shipping: totals.shippingCents / 100,
      tax: totals.taxCents / 100,
      subtotal: totals.totalCents / 100,
      deliveryAddress,
      items: validLines.map((line) => ({ ...line, lineTotal: line.unitPrice * line.quantity })),
    }),
  }
  const serializedOrder = JSON.stringify(orderDetails)
  const fingerprintPayload = billingAddress ? JSON.stringify({ ...orderDetails, billingAddress }) : serializedOrder
  const fingerprint = createHash("sha256").update(fingerprintPayload).digest("hex")
  const amountCents = totals.totalCents
  const orderId = `AURA-${randomUUID()}`
  const paymentInput = { apiKey, orderId, totals, paymentToken, mode, billingZip, billingAddress: cardAddress, deliveryAddress }

  try {
    if (mode === "live") {
      const reserved = await reservePayKingsLiveOrder({
        order_id: orderId,
        attempt_id: attemptId,
        fingerprint,
        amount_cents: amountCents,
        order_details: orderDetails,
      })
      if (!reserved) return retryResponse(await findPayKingsLiveOrder(attemptId), fingerprint)

      const payment = await submitPayKingsPayment(paymentInput)
      return orderResponse(await storePayKingsLiveResponse(reserved, payment))
    }

    const database = await openPayKingsTestOrders()
    try {
      const insert = database.prepare(`
        INSERT INTO orders (order_id, attempt_id, fingerprint, amount_cents, order_details, status)
        VALUES (?, ?, ?, ?, ?, 'processing')
        ON CONFLICT(attempt_id) DO NOTHING
      `).run(orderId, attemptId, fingerprint, amountCents, serializedOrder)

      if (insert.changes === 0) {
        const existing = database.prepare("SELECT * FROM orders WHERE attempt_id = ?").get(attemptId) as PayKingsOrder
        return retryResponse(existing, fingerprint)
      }

      const payment = await submitPayKingsPayment(paymentInput)
      database.prepare(`
        UPDATE orders SET status = ?, transaction_id = ?, response_code = ? WHERE order_id = ?
      `).run(payment.status, payment.transactionId, payment.responseCode, orderId)
      return orderResponse({
        order_id: orderId,
        fingerprint,
        amount_cents: amountCents,
        status: payment.status,
        transaction_id: payment.transactionId,
      })
    } finally {
      database.close()
    }
  } catch {
    console.error("PayKings checkout could not update the order", { orderId, mode })
    return NextResponse.json({ error: "Checkout could not confirm the order. Check its status before trying again." }, { status: 503 })
  }
}

function retryResponse(existing: PayKingsOrder | null, fingerprint: string) {
  if (!existing || existing.fingerprint !== fingerprint) {
    return NextResponse.json({ error: "This checkout attempt belongs to an earlier order." }, { status: 409 })
  }
  return orderResponse(existing)
}
